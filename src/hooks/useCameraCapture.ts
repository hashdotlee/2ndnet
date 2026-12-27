'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { UI_CONFIG } from '@/config/ui.config';
import { compressImageToWebP } from '@/lib/image-compressor';

export interface CapturedPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

export function useCameraCapture() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [compressing, setCompressing] = useState(false);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      stopStream();
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Trình duyệt không hỗ trợ camera trực tiếp.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraReady(true);
      } catch {
        if (!cancelled) {
          setCameraError('Chưa cấp quyền camera. Bạn có thể chọn ảnh từ thư viện.');
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, stopStream]);

  const appendFiles = useCallback(async (rawFiles: Blob[]) => {
    const remaining = UI_CONFIG.camera.maxPhotosPerProduct - photos.length;
    const batch = rawFiles.slice(0, Math.max(0, remaining));
    if (batch.length === 0) return;

    setCompressing(true);
    try {
      const compressed = await Promise.all(batch.map((blob) => compressImageToWebP(blob)));
      const nextItems: CapturedPhoto[] = compressed.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      setPhotos((prev) => [...prev, ...nextItems]);
    } finally {
      setCompressing(false);
    }
  }, [photos.length]);

  const captureSingleBlob = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || !cameraReady) return null;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1080;
    canvas.height = video.videoHeight || 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  }, [cameraReady]);

  const captureFrame = useCallback(async () => {
    if (photos.length >= UI_CONFIG.camera.maxPhotosPerProduct) return;
    const blob = await captureSingleBlob();
    if (blob) await appendFiles([blob]);
  }, [appendFiles, captureSingleBlob, photos.length]);

  const removePhoto = useCallback((id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const clearPhotos = useCallback(() => {
    setPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  }, []);

  const toggleFacing = useCallback(() => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }, []);

  return {
    videoRef,
    cameraReady,
    cameraError,
    photos,
    compressing,
    captureFrame,
    captureSingleBlob,
    appendFiles,
    removePhoto,
    clearPhotos,
    toggleFacing,
  };
}
