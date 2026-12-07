import { useState } from 'react'
import { Button } from '../common/Button'

const fieldClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-4 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

export default function TripForm({
  initialValues = {},
  tripType = 'personal',
  submitLabel = 'Create trip',
  busyLabel = 'Saving...',
  busy = false,
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState({
    title: initialValues.title || '',
    description: initialValues.description || '',
    startDate: initialValues.startDate || '',
    endDate: initialValues.endDate || '',
    maxParticipants: initialValues.maxParticipants ?? '',
    status: initialValues.status || (tripType === 'group' ? 'published' : 'draft'),
  })

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const submit = (event) => {
    event.preventDefault()
    onSubmit({
      ...values,
      description: values.description.trim() || null,
      tripType,
      maxParticipants: values.maxParticipants === '' ? null : Number(values.maxParticipants),
    })
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-4">
        <div>
          <label htmlFor="trip-title" className="mb-1.5 block text-sm font-semibold text-[#14362B]">Trip title</label>
          <input
            id="trip-title"
            className={fieldClass}
            value={values.title}
            onChange={update('title')}
            maxLength="150"
            placeholder={
              tripType === 'group'
                ? 'e.g., Obudu Mountain Resort Weekend or Yankari Game Reserve Safari'
                : 'e.g., Lagos to Erin Ijesha Waterfalls Road Trip'
            }
            required
          />
        </div>
        <div>
          <label htmlFor="trip-description" className="mb-1.5 block text-sm font-semibold text-[#14362B]">Description</label>
          <textarea
            id="trip-description"
            className={fieldClass}
            rows="3"
            value={values.description}
            onChange={update('description')}
            maxLength="2000"
            placeholder={
              tripType === 'group'
                ? 'Share highlights, meeting point, and tips — e.g., cable car views at Obudu Mountain Resort, Wikki Warm Springs at Yankari, or hiking Erin Ijesha Waterfalls.'
                : 'Notes, packing reminders, or highlights for your journey…'
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-[#E8E4DA] pt-5 sm:grid-cols-2">
        <div>
          <label htmlFor="trip-start" className="mb-1.5 block text-sm font-semibold text-[#14362B]">Start date</label>
          <input id="trip-start" className={fieldClass} type="date" value={values.startDate} onChange={update('startDate')} required />
        </div>
        <div>
          <label htmlFor="trip-end" className="mb-1.5 block text-sm font-semibold text-[#14362B]">End date</label>
          <input id="trip-end" className={fieldClass} type="date" value={values.endDate} onChange={update('endDate')} min={values.startDate || undefined} required />
        </div>
      </div>

      {tripType === 'group' && (
        <div>
          <label htmlFor="trip-capacity" className="mb-1.5 block text-sm font-semibold text-[#14362B]">Maximum participants</label>
          <input id="trip-capacity" className={fieldClass} type="number" min="1" max="1000" value={values.maxParticipants} onChange={update('maxParticipants')} placeholder="Leave blank for unlimited" />
          <p className="mt-1.5 text-xs text-[#4A5550]">The organizer is not counted as a participant.</p>
        </div>
      )}

      <div className="border-t border-[#E8E4DA] pt-5">
        <label htmlFor="trip-status" className="mb-1.5 block text-sm font-semibold text-[#14362B]">Status</label>
        <select id="trip-status" className={fieldClass} value={values.status} onChange={update('status')}>
          <option value="draft" className="bg-white text-[#14362B]">Draft</option>
          <option value="published" className="bg-white text-[#14362B]">Published</option>
          <option value="completed" className="bg-white text-[#14362B]">Completed</option>
          <option value="cancelled" className="bg-white text-[#14362B]">Cancelled</option>
        </select>
        {tripType === 'group' && <p className="mt-1.5 text-xs text-[#4A5550]">Only published group trips can be joined.</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-[#E8E4DA] pt-5">
        <Button
          type="submit"
          variant="accent"
          className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
          disabled={busy}
        >
          {busy ? busyLabel : submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
