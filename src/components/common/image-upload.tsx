'use client';

import { useQuery } from '@tanstack/react-query';
import { ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp';
export const MAX_IMAGE_MB = 5;

export function useStorageStatus() {
  return useQuery({ queryKey: ['uploads', 'status'], queryFn: () => api.get<{ enabled: boolean }>('uploads/status'), staleTime: 10 * 60_000 });
}

/** Client-side pre-check; the API re-checks type (by content) and size. */
export function imageProblem(file: File): string | null {
  if (!ACCEPTED_IMAGES.split(',').includes(file.type)) return `${file.name}: only JPEG, PNG or WebP images are allowed`;
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `${file.name}: larger than ${MAX_IMAGE_MB} MB`;
  return null;
}

/** Single image (brand logo, category image, promotion banner) stored in Supabase Storage. */
export function SingleImageUpload({
  value,
  onChange,
  folder,
  disabled,
  label = 'Upload image',
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  folder: 'brands' | 'categories' | 'promotions';
  disabled?: boolean;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const storage = useStorageStatus();
  const unavailable = storage.data?.enabled === false;

  async function upload(file: File) {
    const problem = imageProblem(file);
    if (problem) return toast.error(problem);
    setUploading(true);
    try {
      const result = await api.uploadImage(folder, file);
      onChange(result.url);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className={cn('flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted')}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote storage URL; no optimisation needed in admin
          <img src={value} alt="" className="size-full object-contain" />
        ) : (
          <ImageIcon className="size-5 text-muted-foreground" />
        )}
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={disabled || uploading || unavailable} onClick={() => input.current?.click()}>
            {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
            {value ? 'Replace' : label}
          </Button>
          {value ? (
            <Button type="button" variant="ghost" size="sm" disabled={disabled || uploading} onClick={() => onChange(null)}>
              <Trash2 /> Remove
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {unavailable ? 'Image storage is not configured on the server.' : `JPEG, PNG or WebP, up to ${MAX_IMAGE_MB} MB.`}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGES}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
