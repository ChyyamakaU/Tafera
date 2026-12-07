import { useState } from 'react'
import { Button } from '../common/Button'
import {
  BUDGET_CURRENCIES,
  TRIP_INCLUSION_OPTIONS,
} from '../../utils/tripFormatting'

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
  const initialInclusions = Array.isArray(initialValues.inclusions)
    ? initialValues.inclusions
    : []

  const [values, setValues] = useState({
    title: initialValues.title || '',
    description: initialValues.description || '',
    startDate: initialValues.startDate || '',
    endDate: initialValues.endDate || '',
    maxParticipants: initialValues.maxParticipants ?? '',
    status: initialValues.status || (tripType === 'group' ? 'published' : 'draft'),
    estimatedBudget:
      initialValues.estimatedBudget !== null &&
      initialValues.estimatedBudget !== undefined
        ? String(initialValues.estimatedBudget)
        : '',
    budgetCurrency: initialValues.budgetCurrency || 'NGN',
    inclusions: initialInclusions,
    whatsappGroupLink: initialValues.whatsappGroupLink || '',
    meetingPoint: initialValues.meetingPoint || '',
  })

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const toggleInclusion = (inclusionId) => {
    setValues((current) => {
      const exists = current.inclusions.includes(inclusionId)
      return {
        ...current,
        inclusions: exists
          ? current.inclusions.filter((item) => item !== inclusionId)
          : [...current.inclusions, inclusionId],
      }
    })
  }

  const submit = (event) => {
    event.preventDefault()

    const payload = {
      title: values.title,
      description: values.description.trim() || null,
      startDate: values.startDate,
      endDate: values.endDate,
      maxParticipants:
        values.maxParticipants === '' ? null : Number(values.maxParticipants),
      status: values.status,
      tripType,
    }

    const hadBudget =
      initialValues.estimatedBudget !== null &&
      initialValues.estimatedBudget !== undefined
    if (values.estimatedBudget !== '' || hadBudget) {
      payload.estimatedBudget =
        values.estimatedBudget === '' ? null : Number(values.estimatedBudget)
    }

    if (
      payload.estimatedBudget !== undefined ||
      values.budgetCurrency !== 'NGN' ||
      Boolean(initialValues.budgetCurrency)
    ) {
      payload.budgetCurrency = values.budgetCurrency
    }

    if (values.inclusions.length > 0 || initialInclusions.length > 0) {
      payload.inclusions = values.inclusions
    }

    if (tripType === 'group') {
      const trimmedLink = values.whatsappGroupLink.trim()
      if (trimmedLink || initialValues.whatsappGroupLink) {
        payload.whatsappGroupLink = trimmedLink || null
      }

      const trimmedMeetingPoint = values.meetingPoint.trim()
      if (trimmedMeetingPoint || initialValues.meetingPoint) {
        payload.meetingPoint = trimmedMeetingPoint || null
      }
    }

    onSubmit(payload)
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

      <div className="space-y-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5">
        <div>
          <h3 className="font-heading text-base font-semibold text-[#14362B]">
            {tripType === 'group' ? 'Budget, Inclusions & Coordination' : 'Budget & Inclusions'}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
            {tripType === 'group'
              ? 'Help travellers understand expected costs and prepare private coordination details for approved members.'
              : 'Optional estimated cost and what your itinerary covers.'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr]">
          <div>
            <label htmlFor="trip-budget-currency" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
              Currency
            </label>
            <select
              id="trip-budget-currency"
              className={fieldClass}
              value={values.budgetCurrency}
              onChange={update('budgetCurrency')}
            >
              {BUDGET_CURRENCIES.map((item) => (
                <option key={item.code} value={item.code} className="bg-white text-[#14362B]">
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trip-estimated-budget" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
              Estimated cost per person
            </label>
            <input
              id="trip-estimated-budget"
              className={fieldClass}
              type="number"
              min="0"
              step="1"
              value={values.estimatedBudget}
              onChange={update('estimatedBudget')}
              placeholder="e.g., 85000 (leave blank if TBA)"
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-[#14362B]">What’s included</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Trip inclusions">
            {TRIP_INCLUSION_OPTIONS.map((option) => {
              const selected = values.inclusions.includes(option.id)
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleInclusion(option.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[#14362B] bg-[#14362B] text-[#FAF8F3] shadow-sm'
                      : 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B]/40 hover:bg-[#E1EFE6]/50'
                  }`}
                >
                  {selected ? '✓ ' : '+ '}
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        {tripType === 'group' && (
          <div className="space-y-4 border-t border-[#E8E4DA] pt-4">
            <div>
              <label htmlFor="trip-whatsapp-link" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                Private WhatsApp group invite link
              </label>
              <input
                id="trip-whatsapp-link"
                className={fieldClass}
                type="url"
                maxLength="500"
                value={values.whatsappGroupLink}
                onChange={update('whatsappGroupLink')}
                placeholder="https://chat.whatsapp.com/..."
              />
              <p className="mt-1.5 text-xs text-[#4A5550]">
                Hidden from the public — only visible to travellers you approve.
              </p>
            </div>
            <div>
              <label htmlFor="trip-meeting-point" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                Meeting point
              </label>
              <input
                id="trip-meeting-point"
                className={fieldClass}
                type="text"
                maxLength="300"
                value={values.meetingPoint}
                onChange={update('meetingPoint')}
                placeholder="e.g., Berger Bus Stop, Lagos — 6:00 AM sharp"
              />
              <p className="mt-1.5 text-xs text-[#4A5550]">
                Shared only with approved participants.
              </p>
            </div>
          </div>
        )}
      </div>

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
