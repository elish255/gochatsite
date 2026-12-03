import { api } from "@/integrations/supabase/platform";
import { supabase } from "@/integrations/supabase/client";

export const HOME_MEDIA_BUCKET = "gochati-home-media";
export const HOME_MEDIA_KEY = "gochati-home-media";
export const HOME_MEDIA_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
export const HOME_MEDIA_MAX_BYTES = 50 * 1024 * 1024;

const MEDIA_TABLE = "gochati_home_media";

export type HomeMediaKind = "image" | "video";

export type HomeMediaItem = {
  id: string;
  kind: HomeMediaKind;
  storage_path: string;
  created_at: string;
};

type UploadTicket = {
  path: string;
  token: string;
  kind: HomeMediaKind;
};

export async function fetchHomeMedia(): Promise<HomeMediaItem[]> {
  const { data, error } = await supabase
    .from(MEDIA_TABLE)
    .select("id,kind,storage_path,created_at")
    .order("created_at", { ascending: true });

  if (error) throw error;
  return (data ?? []) as HomeMediaItem[];
}

export function getHomeMediaUrl(storagePath: string) {
  return supabase.storage.from(HOME_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl;
}

export async function uploadHomeMedia(file: File) {
  const ticket = (await api({
    table: MEDIA_TABLE,
    operation: "create_upload",
    payload: { contentType: file.type, size: file.size },
  })) as UploadTicket;

  const { error } = await supabase.storage
    .from(HOME_MEDIA_BUCKET)
    .uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
  if (error) throw error;

  await api({
    table: MEDIA_TABLE,
    operation: "insert",
    payload: { storage_path: ticket.path, kind: ticket.kind },
  });
}

export function deleteHomeMedia(item: HomeMediaItem) {
  return api({
    table: MEDIA_TABLE,
    operation: "delete",
    filters: { id: item.id },
  });
}
