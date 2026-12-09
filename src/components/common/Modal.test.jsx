import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Modal } from './Modal'

function ModalHarness({ onCloseSpy }) {
  const [open, setOpen] = useState(false)

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Dialog
      </button>
      <Modal
        isOpen={open}
        onClose={() => {
          onCloseSpy?.()
          setOpen(false)
        }}
        title="Confirm Claim"
      >
        <input aria-label="Verification note" />
        <button type="button">Submit</button>
      </Modal>
    </div>
  )
}

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(
      <Modal isOpen={false} onClose={() => {}} title="Hidden">
        <p>Body</p>
      </Modal>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('moves focus to close button on open, traps Tab/Shift+Tab, and restores focus on close', async () => {
    const user = userEvent.setup()
    const onCloseSpy = vi.fn()
    render(<ModalHarness onCloseSpy={onCloseSpy} />)

    const trigger = screen.getByRole('button', { name: 'Open Dialog' })
    trigger.focus()
    expect(trigger).toHaveFocus()

    await user.click(trigger)

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(document.body.style.overflow).toBe('hidden')

    const closeBtn = screen.getByRole('button', { name: 'Close dialog' })
    const input = screen.getByLabelText('Verification note')
    const submitBtn = screen.getByRole('button', { name: 'Submit' })

    expect(closeBtn).toHaveFocus()

    // Shift+Tab from first focusable wraps to last
    await user.tab({ shift: true })
    expect(submitBtn).toHaveFocus()

    // Tab from last focusable wraps back to first
    await user.tab()
    expect(closeBtn).toHaveFocus()

    // Typing Spacebar inside input must not close the modal
    await user.click(input)
    await user.type(input, 'black leather')
    expect(input).toHaveValue('black leather')
    expect(onCloseSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // Escape closes modal and restores focus to trigger
    await user.keyboard('{Escape}')
    expect(onCloseSpy).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(document.body.style.overflow).toBe('')
  })

  it('calls onClose when clicking the backdrop', () => {
    const onClose = vi.fn()
    const { container } = render(
      <Modal isOpen={true} onClose={onClose} title="Backdrop Test">
        <p>Content</p>
      </Modal>,
    )

    const backdrop = container.querySelector('[aria-hidden="true"]')
    expect(backdrop).toBeTruthy()
    fireEvent.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
