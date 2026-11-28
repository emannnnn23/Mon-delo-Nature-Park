import { Expand } from "lucide-react";

/**
 * Goes inside a photo button that opens the viewer: "Open photo" for screen
 * readers (it becomes part of the button's name, in front of the image's
 * alt text) and a small corner icon that tells sighted visitors the photo
 * can be enlarged. The button must be `relative`.
 */
export function OpenPhotoHint() {
  return (
    <>
      <span className="sr-only">Open photo: </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 bottom-2 z-10 inline-flex size-8 items-center justify-center rounded-full bg-ink-900/60 text-ivory-50"
      >
        <Expand aria-hidden="true" className="size-4" />
      </span>
    </>
  );
}
