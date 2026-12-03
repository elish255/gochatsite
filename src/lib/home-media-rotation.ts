export const HOME_MEDIA_IMAGE_DURATION_MS = 5000;

export function nextHomeMediaIndex(current: number, length: number) {
  if (length <= 0) return 0;
  return (current + 1) % length;
}
