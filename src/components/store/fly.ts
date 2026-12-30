/**
 * The saree's photo flies into the bag. Finishes at once when there is no photo or bag in view,
 * or when the visitor asked for less motion.
 */
export async function flyToBag(from: Element | null) {
  const card = from?.closest(".sj-card, .sj-reel, .sj-item, [data-fly]") ?? document.querySelector("[data-fly]");
  const photo = card?.querySelector("img");
  const bag = [...document.querySelectorAll("[data-bagopen]")].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  });
  if (!photo || !bag || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const a = photo.getBoundingClientRect();
  const b = bag.getBoundingClientRect();
  const copy = Object.assign(new Image(), { src: photo.currentSrc || photo.src, alt: "" });
  Object.assign(copy.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, objectFit: "cover", objectPosition: "50% 0", borderRadius: "8px", zIndex: "80", pointerEvents: "none", maxWidth: "none" });
  document.body.append(copy);
  const dx = b.left + b.width / 2 - a.left - a.width / 2;
  const dy = b.top + b.height / 2 - a.top - a.height / 2;
  try {
    await copy.animate(
      [{ transform: "none" }, { transform: `translate(${dx * 0.45}px, ${dy * 0.7 - 40}px) scale(0.42) rotate(-7deg)`, offset: 0.55 }, { transform: `translate(${dx}px, ${dy}px) scale(0.04) rotate(8deg)`, opacity: 0.6 }],
      { duration: 720, easing: "cubic-bezier(0.5, 0, 0.3, 1)" },
    ).finished;
    bag.animate([{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], 300);
  } catch {
    // The page changed under it: nothing to show any more.
  } finally {
    copy.remove();
  }
}
