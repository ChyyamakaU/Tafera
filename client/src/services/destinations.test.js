import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from './api'
import { fetchCsrfToken } from './auth'
import {
  createDestination,
  deleteDestination,
  deleteDestinationImage,
  fetchCommunityDestinationPhotos,
  fetchMyDestination,
  fetchMyDestinations,
  updateDestination,
  uploadDestinationImage,
} from './destinations'

vi.mock('./api', () => ({ request: vi.fn() }))
vi.mock('./auth', () => ({ fetchCsrfToken: vi.fn() }))

describe('destination API service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchCsrfToken.mockResolvedValue('csrf-token')
  })

  it('creates a destination with an optional cover photo as multipart data with CSRF protection', async () => {
    const file = new File(['photo-bytes'], 'obudu.jpg', { type: 'image/jpeg' })
    const created = { id: 'destination-1', name: 'Obudu Mountain Resort', slug: 'obudu-mountain-resort' }
    request.mockResolvedValue({ data: { destination: created } })

    await expect(createDestination({
      name: 'Obudu Mountain Resort',
      country: 'Nigeria',
      state: 'Cross River',
      location: 'Obanliku, Cross River State',
      description: 'Cool highland resort with cable cars and waterfalls.',
      caption: 'Morning mist over the plateau',
      file,
    })).resolves.toEqual(created)

    const [url, options] = request.mock.calls[0]
    expect(url).toBe('/api/destinations')
    expect(options.method).toBe('POST')
    expect(options.headers).toEqual({ 'X-CSRF-Token': 'csrf-token' })
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('name')).toBe('Obudu Mountain Resort')
    expect(options.body.get('image')).toBe(file)
  })

  it('updates and deletes an owned destination with CSRF protection', async () => {
    request.mockResolvedValueOnce({ data: { destination: { id: 'destination-1', name: 'Idanre Hills' } } })
    await expect(updateDestination('destination-1', { name: 'Idanre Hills' })).resolves.toEqual({
      id: 'destination-1',
      name: 'Idanre Hills',
    })
    expect(request).toHaveBeenCalledWith('/api/destinations/destination-1', {
      method: 'PATCH',
      headers: { 'X-CSRF-Token': 'csrf-token' },
      body: JSON.stringify({ name: 'Idanre Hills' }),
    })

    request.mockResolvedValueOnce(null)
    await deleteDestination('destination-1')
    expect(request).toHaveBeenCalledWith('/api/destinations/destination-1', {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': 'csrf-token' },
    })
  })

  it('posts a captioned image as multipart data with CSRF protection', async () => {
    const file = new File(['photo-bytes'], 'lekki.jpg', { type: 'image/jpeg' })
    const image = { id: 'photo-1', caption: 'Canopy walk at Lekki' }
    request.mockResolvedValue({ data: { image } })

    await expect(uploadDestinationImage('destination-1', { file, caption: '  Canopy walk at Lekki  ' }))
      .resolves.toEqual(image)

    const [url, options] = request.mock.calls[0]
    expect(url).toBe('/api/destinations/destination-1/images')
    expect(options.method).toBe('POST')
    expect(options.headers).toEqual({ 'X-CSRF-Token': 'csrf-token' })
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('image')).toBe(file)
    expect(options.body.get('caption')).toBe('Canopy walk at Lekki')
  })

  it('loads the public community gallery with Nigerian destination filters', async () => {
    request.mockResolvedValue({ data: { photos: [], pagination: { total: 0 } } })

    await fetchCommunityDestinationPhotos({
      q: 'Obudu',
      country: 'Nigeria',
      state: 'Cross River',
      page: 2,
      limit: 12,
    })

    expect(request).toHaveBeenCalledWith(
      '/api/destinations/community?q=Obudu&country=Nigeria&state=Cross+River&page=2&limit=12'
    )
  })

  it('loads the current user personal destinations', async () => {
    request.mockResolvedValue({ data: { destinations: [{ id: 'destination-1' }] } })

    await expect(fetchMyDestinations()).resolves.toEqual([{ id: 'destination-1' }])
    expect(request).toHaveBeenCalledWith('/api/destinations/mine')
  })

  it('loads one personal destination by encoded slug', async () => {
    request.mockResolvedValue({ data: { destination: { id: 'destination-1' } } })

    await expect(fetchMyDestination('obudu mountain')).resolves.toEqual({ id: 'destination-1' })
    expect(request).toHaveBeenCalledWith('/api/destinations/mine/obudu%20mountain')
  })

  it('sends a CSRF-protected delete for an image contribution', async () => {
    request.mockResolvedValue(null)

    await deleteDestinationImage('destination-1', 'photo-1')

    expect(request).toHaveBeenCalledWith('/api/destinations/destination-1/images/photo-1', {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': 'csrf-token' },
    })
  })
})
