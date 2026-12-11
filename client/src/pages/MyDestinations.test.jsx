import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MyDestinations from './MyDestinations'
import {
  createDestination,
  deleteDestination,
  fetchMyDestinations,
} from '../services/destinations'

vi.mock('../services/destinations', () => ({
  fetchMyDestinations: vi.fn(),
  createDestination: vi.fn(),
  deleteDestination: vi.fn(),
}))

describe('My Destinations personal contribution hub', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists destinations created by the user and photo contributions with Nigerian details', async () => {
    fetchMyDestinations.mockResolvedValue([
      {
        id: 'destination-1',
        name: 'Obudu Mountain Resort',
        slug: 'obudu-mountain-resort',
        country: 'Nigeria',
        state: 'Cross River',
        location: 'Calabar, Cross River State',
        description: 'Cool mountain plateau with cable cars.',
        isCreator: true,
        contributedPhotoCount: 3,
        representativeImage: { id: 'photo-1', imageUrl: 'https://images.example/obudu.jpg' },
      },
      {
        id: 'destination-2',
        name: 'Lekki Conservation Centre',
        slug: 'lekki-conservation-centre',
        country: 'Nigeria',
        state: 'Lagos',
        location: 'Lekki, Lagos',
        isCreator: false,
        contributedPhotoCount: 1,
        representativeImage: { id: 'photo-2', imageUrl: 'https://images.example/lekki.jpg' },
      },
    ])

    render(<MemoryRouter><MyDestinations /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Obudu Mountain Resort' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lekki Conservation Centre' })).toBeInTheDocument()
    expect(screen.getByText('Created by you')).toBeInTheDocument()
    expect(screen.getByText('Photo contribution')).toBeInTheDocument()
    expect(screen.getByText('3 photos contributed')).toBeInTheDocument()
    expect(screen.getByText('1 photo contributed')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit & manage' })).toHaveAttribute('href', '/my-destinations/obudu-mountain-resort')
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(1)
  })

  it('lets a user contribute a Nigerian destination with a cover photo directly to Explore', async () => {
    fetchMyDestinations.mockResolvedValue([])
    createDestination.mockResolvedValue({
      id: 'dest-new',
      name: 'Erin Ijesha (Olumirin) Waterfalls',
      slug: 'erin-ijesha-olumirin-waterfalls',
      country: 'Nigeria',
      state: 'Osun',
      location: 'Ijesha, Osun State',
      description: 'Seven-tiered cascading waterfall surrounded by lush hills and cool forest air.',
      coverImage: { id: 'img-1', imageUrl: 'https://images.example/erin.jpg' },
      images: [{ id: 'img-1', imageUrl: 'https://images.example/erin.jpg' }],
    })

    render(<MemoryRouter><MyDestinations /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: '+ Contribute destination' }))
    expect(screen.getByPlaceholderText('Obudu Mountain Resort')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Calabar, Cross River State')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Destination name'), {
      target: { value: 'Erin Ijesha (Olumirin) Waterfalls' },
    })
    fireEvent.change(screen.getByLabelText('State or region'), {
      target: { value: 'Osun' },
    })
    fireEvent.change(screen.getByLabelText('City or specific location'), {
      target: { value: 'Ijesha, Osun State' },
    })
    fireEvent.change(screen.getByLabelText(/Description & travel tips/i), {
      target: { value: 'Seven-tiered cascading waterfall surrounded by lush hills and cool forest air.' },
    })

    const file = new File(['image-bytes'], 'erin-ijesha.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText(/Cover photo/i), { target: { files: [file] } })

    fireEvent.click(screen.getByRole('button', { name: 'Publish to Explore' }))

    await waitFor(() =>
      expect(createDestination).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Erin Ijesha (Olumirin) Waterfalls',
          country: 'Nigeria',
          state: 'Osun',
          location: 'Ijesha, Osun State',
          file,
        }),
      ),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(/published to Explore/i)
    expect(screen.getByRole('link', { name: 'View on Explore →' })).toHaveAttribute(
      'href',
      '/destinations/erin-ijesha-olumirin-waterfalls',
    )
  })

  it('allows owner to delete an owned destination from My Destinations', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fetchMyDestinations.mockResolvedValue([
      {
        id: 'destination-1',
        name: 'Zuma Rock',
        slug: 'zuma-rock',
        country: 'Nigeria',
        state: 'Niger',
        location: 'Suleja, Niger State',
        isCreator: true,
        contributedPhotoCount: 0,
      },
    ])
    deleteDestination.mockResolvedValue(undefined)

    render(<MemoryRouter><MyDestinations /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleteDestination).toHaveBeenCalledWith('destination-1'))
    expect(screen.queryByRole('heading', { name: 'Zuma Rock' })).not.toBeInTheDocument()
  })

  it('auto-fills read-only State capital when selecting a Nigerian state and blocks mismatched capitals', async () => {
    fetchMyDestinations.mockResolvedValue([])
    render(<MemoryRouter><MyDestinations /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: '+ Contribute destination' }))

    fireEvent.change(screen.getByLabelText('Destination name'), {
      target: { value: 'National War Museum' },
    })
    fireEvent.change(screen.getByLabelText('State or region'), {
      target: { value: 'Abia' },
    })

    const capitalInput = screen.getByLabelText('State capital')
    expect(capitalInput).toHaveValue('Umuahia')
    expect(capitalInput).toHaveAttribute('readonly')
    expect(screen.getByLabelText('City or specific location')).toHaveValue('Umuahia')

    fireEvent.change(screen.getByLabelText('City or specific location'), {
      target: { value: 'Jos' },
    })
    fireEvent.change(screen.getByLabelText(/Description & travel tips/i), {
      target: { value: 'Historic Nigerian museum with outdoor artifacts and local exhibits.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Publish to Explore' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Umuahia/i)
    expect(createDestination).not.toHaveBeenCalled()
  })
})
