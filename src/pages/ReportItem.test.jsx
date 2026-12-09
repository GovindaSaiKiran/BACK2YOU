import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReportItem } from './ReportItem'
import * as aiService from '../services/aiService'

vi.mock('../contexts/authContext', () => ({
  useAuth: () => ({
    user: { uid: 'uid-report-1', displayName: 'Jordan Lee', email: 'jordan@campus.edu' },
    profile: { displayName: 'Jordan Lee' },
    isAuthenticated: true,
    isFirebaseConfigured: true,
  }),
}))

vi.mock('../services/aiService', () => ({
  analyzeImageFile: vi.fn().mockResolvedValue({
    attributes: {
      category: 'Electronics',
      primary_colors: ['Silver', 'Space Gray'],
      visible_attributes: ['14-inch aluminum chassis', 'Corner sticker'],
      brand_or_markings: 'Apple MacBook Pro',
      structured_description:
        'Silver 14-inch aluminum laptop with a small corner sticker on the lid.',
    },
  }),
  fileToDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,iVBORw0KGgo='),
}))

vi.mock('../services/itemService', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    submitItemReport: vi.fn().mockResolvedValue({ id: 'rep-1' }),
    fetchCandidateMatches: vi.fn().mockResolvedValue([]),
  }
})

describe('ReportItem AI Image Understanding Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-preview')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('analyzes an uploaded photo with Gemini and applies the structured summary', async () => {
    render(
      <MemoryRouter>
        <ReportItem />
      </MemoryRouter>,
    )

    // Step 1: Choose lost item & advance to details step (react-hook-form trigger is async)
    fireEvent.click(screen.getByRole('button', { name: /I lost something/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    // Step 2: Fill required item details & advance to Photo step
    const itemNameInput = await screen.findByLabelText(/Item name/i)
    fireEvent.change(itemNameInput, {
      target: { value: 'Silver 14-inch Laptop' },
    })
    fireEvent.change(screen.getByLabelText(/Category/i), {
      target: { value: 'Electronics' },
    })
    fireEvent.change(screen.getByLabelText(/Approximate date and time/i), {
      target: { value: '2026-12-09T10:30' },
    })
    fireEvent.change(screen.getByLabelText(/Campus or area location/i), {
      target: { value: 'Science Library' },
    })
    fireEvent.change(screen.getByLabelText(/Public description/i), {
      target: { value: 'Lost laptop left near second floor quiet study desk.' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    // Step 3: Upload PNG file in ImageUploader and analyze with AI
    const fileInput = await screen.findByLabelText(/Item photo/i)
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], 'laptop.png', {
      type: 'image/png',
    })
    fireEvent.change(fileInput, { target: { files: [pngFile] } })

    const analyzeBtn = await screen.findByRole('button', {
      name: /Analyze photo with AI/i,
    })
    fireEvent.click(analyzeBtn)

    await waitFor(() => {
      expect(aiService.analyzeImageFile).toHaveBeenCalledTimes(1)
    })

    expect(
      await screen.findByText(/Silver 14-inch aluminum laptop with a small corner sticker/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Electronics')).toBeInTheDocument()
    expect(screen.getByText('Silver')).toBeInTheDocument()
    expect(screen.getByText('Space Gray')).toBeInTheDocument()

    // Apply extracted summary and return to Step 2 to confirm it populated Public description
    fireEvent.click(
      screen.getByRole('button', { name: /Append extracted summary to description/i }),
    )
    fireEvent.click(screen.getByRole('button', { name: /Previous/i }))

    const descField = await screen.findByLabelText(/Public description/i)
    expect(descField.value).toContain('Silver 14-inch aluminum laptop')
  })
})
