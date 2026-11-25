/** Режим ?static=1 отключает анимации появления: нужен для скриншотов в headless-браузере. */
export const STATIC = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("static");
