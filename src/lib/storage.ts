import { createHash, createHmac } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv, isR2Configured } from '@/config/env';

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeS3Path(objectKey: string): string {
  return objectKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Zero-dependency AWS Signature V4 request sender for Cloudflare R2.
 * Eliminates ~15MB of @aws-sdk/client-s3 bundle overhead in Serverless functions!
 */
async function sendR2SignedRequest(
  method: 'PUT' | 'DELETE',
  objectKey: string,
  body?: Buffer,
  contentType?: string
): Promise<void> {
  const env = getServerEnv();
  const accountId = env.R2_ACCOUNT_ID!;
  const accessKeyId = env.R2_ACCESS_KEY_ID!;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY!;
  const bucket = env.R2_BUCKET_NAME!;

  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodeS3Path(objectKey)}`;
  const region = 'auto';
  const service = 's3';

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body ?? '');

  const headersMap: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };

  if (method === 'PUT') {
    headersMap['cache-control'] = IMMUTABLE_CACHE_CONTROL;
    headersMap['content-type'] = contentType || 'image/webp';
  }

  const sortedHeaderKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headersMap[k]}\n`)
    .join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders: Record<string, string> = {
    Authorization: authorization,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (method === 'PUT') {
    fetchHeaders['Cache-Control'] = IMMUTABLE_CACHE_CONTROL;
    fetchHeaders['Content-Type'] = contentType || 'image/webp';
  }

  const res = await fetch(`https://${host}${canonicalUri}`, {
    method,
    headers: fetchHeaders,
    body: body ? new Uint8Array(body) : undefined,
  });

  if (!res.ok && !(method === 'DELETE' && res.status === 404)) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloudflare R2 ${method} lỗi (HTTP ${res.status}): ${errText.slice(0, 180)}`);
  }
}

export async function uploadPublicObject(params: {
  path: string;
  buffer: Buffer;
  contentType?: string;
  supabaseFallback?: SupabaseClient | null;
}): Promise<string> {
  const cleanKey = params.path.replace(/^\/+/, '');

  if (isR2Configured()) {
    await sendR2SignedRequest('PUT', cleanKey, params.buffer, params.contentType || 'image/webp');
    const publicBase = getServerEnv().R2_PUBLIC_URL!.replace(/\/$/, '');
    return `${publicBase}/${encodeS3Path(cleanKey)}`;
  }

  if (!params.supabaseFallback) {
    throw new Error('Chưa cấu hình Cloudflare R2 hoặc Supabase Storage.');
  }

  const { error } = await params.supabaseFallback.storage
    .from('product-images')
    .upload(cleanKey, params.buffer, {
      contentType: params.contentType || 'image/webp',
      cacheControl: '31536000',
      upsert: true,
    });

  if (error) {
    throw new Error(`Lỗi tải ảnh: ${error.message}`);
  }

  const { data } = params.supabaseFallback.storage.from('product-images').getPublicUrl(cleanKey);
  return data.publicUrl;
}

export async function deletePublicObjects(params: {
  paths: string[];
  supabaseFallback?: SupabaseClient | null;
}): Promise<void> {
  const validPaths = params.paths.map((p) => p.replace(/^\/+/, '')).filter(Boolean);
  if (validPaths.length === 0) return;

  if (isR2Configured()) {
    await Promise.allSettled(validPaths.map((key) => sendR2SignedRequest('DELETE', key)));
    return;
  }

  if (params.supabaseFallback) {
    await params.supabaseFallback.storage.from('product-images').remove(validPaths);
  }
}
