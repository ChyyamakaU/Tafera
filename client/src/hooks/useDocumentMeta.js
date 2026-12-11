import { useEffect } from 'react'

export const DEFAULT_DOCUMENT_TITLE =
  'Tafera — Discover Destinations, Group Trips & Verified Local Guides'
export const DEFAULT_DOCUMENT_DESCRIPTION =
  'Discover Nigerian destinations, curated group trips, real-time safety updates, and verified local tour guides on Tafera.'
export const DEFAULT_OG_IMAGE_PATH = '/og-preview.jpg'

const upsertMetaTag = (attrName, attrValue, content) => {
  if (typeof document === 'undefined' || !document.head) return
  const selector = `meta[${attrName}="${attrValue}"]`
  let tag = document.head.querySelector(selector)
  if (!content) return
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attrName, attrValue)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

const resolveMetaImageUrl = (rawImage) => {
  if (typeof rawImage === 'string' && /^https?:\/\//i.test(rawImage.trim())) {
    return rawImage.trim()
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    try {
      return new URL(DEFAULT_OG_IMAGE_PATH, window.location.origin).toString()
    } catch {
      return DEFAULT_OG_IMAGE_PATH
    }
  }
  return DEFAULT_OG_IMAGE_PATH
}

/**
 * Updates document.title and Open Graph / Twitter meta tags in-app while a
 * detail view is active, and restores Tafera's branded defaults on unmount.
 */
export function useDocumentMeta({
  title,
  description,
  image,
  url,
  type = 'website',
} = {}) {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined

    const nextTitle = title || DEFAULT_DOCUMENT_TITLE
    const nextDescription = description || DEFAULT_DOCUMENT_DESCRIPTION
    const nextImage = resolveMetaImageUrl(image)
    const nextUrl =
      url || (typeof window !== 'undefined' ? window.location.href : '')

    document.title = nextTitle
    upsertMetaTag('name', 'description', nextDescription)
    upsertMetaTag('property', 'og:type', type)
    upsertMetaTag('property', 'og:title', nextTitle)
    upsertMetaTag('property', 'og:description', nextDescription)
    upsertMetaTag('property', 'og:image', nextImage)
    if (nextUrl) {
      upsertMetaTag('property', 'og:url', nextUrl)
    }
    upsertMetaTag('name', 'twitter:title', nextTitle)
    upsertMetaTag('name', 'twitter:description', nextDescription)
    upsertMetaTag('name', 'twitter:image', nextImage)

    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE
      const fallbackImage = resolveMetaImageUrl('')
      upsertMetaTag('name', 'description', DEFAULT_DOCUMENT_DESCRIPTION)
      upsertMetaTag('property', 'og:type', 'website')
      upsertMetaTag('property', 'og:title', DEFAULT_DOCUMENT_TITLE)
      upsertMetaTag('property', 'og:description', DEFAULT_DOCUMENT_DESCRIPTION)
      upsertMetaTag('property', 'og:image', fallbackImage)
      upsertMetaTag('name', 'twitter:title', DEFAULT_DOCUMENT_TITLE)
      upsertMetaTag('name', 'twitter:description', DEFAULT_DOCUMENT_DESCRIPTION)
      upsertMetaTag('name', 'twitter:image', fallbackImage)
    }
  }, [title, description, image, url, type])
}
