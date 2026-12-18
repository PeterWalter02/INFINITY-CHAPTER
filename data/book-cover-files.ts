export const coverExtensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export const maxCoverSize = 5 * 1024 * 1024;

export function coverExtension(type: string) {
  return Object.hasOwn(coverExtensions, type) ? coverExtensions[type as keyof typeof coverExtensions] : undefined;
}
