import { useState, type FormEvent } from "react";
import useSWR from "swr";
import { Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteHomeMedia,
  fetchHomeMedia,
  getHomeMediaUrl,
  HOME_MEDIA_ACCEPT,
  HOME_MEDIA_KEY,
  HOME_MEDIA_MAX_BYTES,
  type HomeMediaItem,
  uploadHomeMedia,
} from "@/lib/gochati-home-media";

const ACCEPTED_TYPES = HOME_MEDIA_ACCEPT.split(",");

type Message = { text: string; ok: boolean };

function describeError(cause: unknown, fallback: string) {
  return cause instanceof Error ? cause.message : fallback;
}

function validateFile(file: File) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return "Chagua picha (JPG, PNG, WEBP, GIF) au video (MP4, WEBM, MOV).";
  }
  if (file.size > HOME_MEDIA_MAX_BYTES) {
    return "Faili ni kubwa mno. Kikomo ni 50MB.";
  }
  return "";
}

export function AdminHomeMedia() {
  const {
    data: items = [],
    error: loadError,
    isLoading,
    mutate,
  } = useSWR(HOME_MEDIA_KEY, fetchHomeMedia);
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<Message | null>(null);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;

    const problem = validateFile(file);
    if (problem) {
      setMessage({ text: problem, ok: false });
      return;
    }

    setBusy("upload");
    setMessage(null);
    try {
      await uploadHomeMedia(file);
      await mutate();
      setFile(null);
      setInputKey((key) => key + 1);
      setMessage({ text: "Media imepakiwa. Itaonekana kwa watumiaji wasio Active.", ok: true });
    } catch (cause) {
      setMessage({ text: "Imeshindwa kupakia: " + describeError(cause, "jaribu tena"), ok: false });
    } finally {
      setBusy("");
    }
  }

  async function handleDelete(item: HomeMediaItem, position: number) {
    if (!window.confirm(`Futa media namba ${position}?`)) return;

    setBusy(item.id);
    setMessage(null);
    try {
      await deleteHomeMedia(item);
      await mutate();
      setMessage({ text: "Media imefutwa.", ok: true });
    } catch (cause) {
      setMessage({ text: "Imeshindwa kufuta: " + describeError(cause, "jaribu tena"), ok: false });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="card-soft mt-4 flex flex-col gap-4 p-4" aria-labelledby="home-media-title">
      <form
        className="flex flex-col gap-3 rounded-xl border border-border p-4"
        onSubmit={handleUpload}
      >
        <h2 id="home-media-title" className="text-xl font-bold">
          Media ya ukurasa wa mwanzo
        </h2>
        <p className="text-sm leading-relaxed">
          Picha na video hizi zinaonyeshwa kwa mzunguko kwa watumiaji wasio Active. Video inacheza
          hadi mwisho kisha inafuata inayofuata; picha inaonyeshwa kwa sekunde 5.
        </p>
        <label htmlFor="home-media-file" className="text-sm font-semibold">
          Chagua picha au video
        </label>
        <input
          id="home-media-file"
          key={inputKey}
          type="file"
          accept={HOME_MEDIA_ACCEPT}
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="text-sm"
        />
        <Button
          type="submit"
          disabled={!file || busy === "upload"}
          className="self-start font-bold"
        >
          <Upload className="size-4" aria-hidden="true" />
          {busy === "upload" ? "Inapakia..." : "Pakia"}
        </Button>
        <p className="text-xs text-muted-foreground">Ukubwa wa juu ni 50MB kwa kila faili.</p>
      </form>

      {message && (
        <p
          role="status"
          className={
            message.ok
              ? "text-sm font-semibold text-primary"
              : "text-sm font-semibold text-destructive"
          }
        >
          {message.text}
        </p>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">Inapakia orodha ya media...</p>}
      {loadError && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          Imeshindwa kupakia orodha ya media.
        </p>
      )}
      {!isLoading && !loadError && items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Bado hakuna media. Pakia picha au video hapo juu.
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item, index) => {
          const kindLabel = item.kind === "video" ? "video" : "picha";
          const src = getHomeMediaUrl(item.storage_path);
          return (
            <li key={item.id} className="flex flex-col gap-3 rounded-xl border border-border p-3">
              <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
                {item.kind === "video" ? (
                  <video
                    src={src}
                    className="size-full object-cover"
                    controls
                    muted
                    preload="metadata"
                    aria-label={`Video namba ${index + 1}`}
                  />
                ) : (
                  <img
                    src={src}
                    alt={`Picha namba ${index + 1}`}
                    className="size-full object-cover"
                    loading="lazy"
                  />
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">
                  {index + 1}. {kindLabel === "video" ? "Video" : "Picha"}
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busy === item.id}
                  onClick={() => void handleDelete(item, index + 1)}
                  aria-label={`Futa ${kindLabel} namba ${index + 1}`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {busy === item.id ? "Inafuta..." : "Futa"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
