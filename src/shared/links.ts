export const isExternalLink = (url: string): boolean => /^(https?:\/\/|mailto:)/i.test(url)
