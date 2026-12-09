import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axe from 'axe-core'

import { Home } from '../pages/Home'
import { Login } from '../pages/Login'
import { Signup } from '../pages/Signup'
import { Explore } from '../pages/Explore'
import { ReportItem } from '../pages/ReportItem'
import { Dashboard } from '../pages/Dashboard'
import { Claims } from '../pages/Claims'
import { Messages } from '../pages/Messages'
import { Modal } from '../components/common/Modal'
import { AssistantPanel } from '../components/ai/AssistantPanel'
import { PageLayout } from '../components/layout/PageLayout'
import { ThemeProvider } from '../hooks/useTheme'
import { AIAssistant } from '../pages/AIAssistant'
import { ItemDetails } from '../pages/ItemDetails'
import { Routes, Route } from 'react-router-dom'

vi.mock('../contexts/authContext', () => ({
  useAuth: () => ({
    user: { uid: 'test-uid-1', displayName: 'Alex Rivera', email: 'alex@campus.edu' },
    profile: { displayName: 'Alex Rivera', role: 'user' },
    isAuthenticated: true,
    isFirebaseConfigured: true,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signInWithGoogle: vi.fn(),
    resetPassword: vi.fn(),
  }),
}))

vi.mock('../services/itemService', async (importOriginal) => {
  const actual = await importOriginal()
  const sampleItem = {
    id: 'item-1',
    title: 'Black Leather Wallet',
    status: 'lost',
    category: 'Wallets',
    location: 'Science Library',
    locationDetail: 'Second floor study desk',
    description: 'Bifold wallet with silver zipper.',
    shortDescription: 'Bifold wallet with silver zipper.',
    fullDescription: 'Bifold wallet with silver zipper.',
    reportedAt: '2026-12-08T10:00:00Z',
    reportedAtLabel: 'Dec 8, 2026',
    reporterUid: 'other-uid',
    reporterAlias: 'Jordan',
    image: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    imageAlt: 'Black Leather Wallet placeholder image',
    hasPrivateVerification: true,
  }
  return {
    ...actual,
    fetchItems: vi.fn().mockResolvedValue([sampleItem]),
    fetchItemById: vi.fn().mockResolvedValue(sampleItem),
    findCandidateMatches: vi.fn().mockResolvedValue([]),
    submitItemReport: vi.fn().mockResolvedValue({ id: 'new-item-1' }),
  }
})

vi.mock('../services/dashboardService', () => ({
  fetchDashboardData: vi.fn().mockResolvedValue({
    myLostReports: [
      {
        id: 'item-1',
        title: 'Black Leather Wallet',
        location: 'Science Library',
        reportedAt: '2026-12-08T10:00:00Z',
      },
    ],
    myFoundReports: [],
    potentialMatches: [],
    notifications: [
      {
        id: 'notif-1',
        type: 'claim',
        relatedId: 'claim-1',
        title: 'Claim status update',
        body: 'Someone responded to your verification check.',
        read: false,
        createdAt: '2026-12-09T09:00:00Z',
      },
    ],
    claims: [
      {
        id: 'claim-1',
        itemTitle: 'Black Leather Wallet',
        direction: 'submitted',
        otherPartyAlias: 'Jordan',
        status: 'pending',
        statusLabel: 'Pending review',
      },
    ],
    recentActivity: [{ id: 'act-1', title: 'Submitted lost report', time: '2h ago' }],
  }),
  formatTimestamp: (val) => (val ? 'Dec 9, 2026' : 'Recently'),
  markNotificationRead: vi.fn().mockResolvedValue(undefined),
  markAllNotificationsRead: vi.fn().mockResolvedValue(undefined),
  clearUserNotifications: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../services/claimService', () => {
  const claimList = [
    {
      id: 'claim-1',
      itemId: 'item-1',
      itemTitle: 'Black Leather Wallet',
      direction: 'submitted',
      otherPartyAlias: 'Jordan',
      claimantUid: 'test-uid-1',
      claimantName: 'Alex Rivera',
      ownerOrFinderUid: 'other-uid',
      ownerOrFinderName: 'Jordan',
      status: 'pending',
      statusLabel: 'Pending verification',
      recoveryStep: 1,
      recoverySteps: ['Claim submitted', 'Ownership check', 'Handoff scheduled', 'Returned'],
      verificationResponse: 'Inside left pocket has a transit card.',
      flaggedForReview: false,
      conversationId: 'conv-1',
      createdAt: '2026-12-09T08:00:00Z',
    },
  ]
  return {
    RECOVERY_STEPS: ['Claim submitted', 'Ownership check', 'Handoff scheduled', 'Returned'],
    CLAIM_STATUS_LABELS: {
      pending: 'Pending verification',
      verified: 'Verified',
      rejected: 'Rejected',
      returned: 'Returned',
    },
    fetchUserClaimForItem: vi.fn().mockResolvedValue(null),
    fetchUserClaims: vi.fn().mockResolvedValue({
      all: claimList,
      submitted: claimList,
      received: [],
    }),
    submitClaim: vi.fn().mockResolvedValue({ claimId: 'claim-new' }),
    updateClaimStatus: vi.fn().mockResolvedValue(undefined),
    flagSuspiciousClaim: vi.fn().mockResolvedValue(undefined),
  }
})

vi.mock('../services/messageService', () => ({
  subscribeToUserConversations: vi.fn((_uid, onData) => {
    onData([
      {
        id: 'conv-1',
        itemTitle: 'Black Leather Wallet',
        participantUids: ['test-uid-1', 'other-uid'],
        participantNames: { 'test-uid-1': 'Alex Rivera', 'other-uid': 'Jordan' },
        lastMessageText: 'Hi, is there a transit card inside?',
        lastMessageAt: '2026-12-09T09:15:00Z',
      },
    ])
    return () => {}
  }),
  subscribeToConversationMessages: vi.fn((_convId, onData) => {
    onData([
      {
        id: 'msg-1',
        senderUid: 'other-uid',
        senderName: 'Jordan',
        text: 'Hi, is there a transit card inside?',
        createdAt: '2026-12-09T09:15:00Z',
      },
    ])
    return () => {}
  }),
  sendConversationMessage: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../services/aiService', () => ({
  fileToDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,iVBORw0KGgo='),
  sendAIChatStream: vi.fn().mockResolvedValue({ reply: 'Mocked reply', toolsUsed: [] }),
  fetchAIConversationDetail: vi.fn().mockResolvedValue({ messages: [] }),
  subscribeToUserAIConversations: vi.fn((_uid, onData) => {
    onData([{ id: 'ai-conv-1', title: 'Wallet Search Help', lastMessageText: 'Found 1 match' }])
    return () => {}
  }),
  deleteAIConversation: vi.fn().mockResolvedValue(undefined),
  executeConfirmedAction: vi.fn().mockResolvedValue({ result: { message: 'Done' } }),
  analyzeImageFile: vi.fn().mockResolvedValue({
    category: 'Wallets',
    primary_colors: ['Black'],
    visible_attributes: ['Silver zipper'],
    structured_description: 'Black bifold wallet with silver zipper.',
  }),
}))

async function expectNoSeriousAxeViolations(container) {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute CSS background/color cascade for full contrast;
      // contrast ratios are enforced via WCAG 2.2 AA CSS tokens in src/index.css.
      'color-contrast': { enabled: false },
    },
  })
  const blocking = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  )
  expect(
    blocking,
    blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`).join('\n'),
  ).toEqual([])
}

describe('WCAG 2.2 AA Automated Accessibility (axe-core)', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('Home has zero serious/critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <main>
          <Home />
        </main>
      </MemoryRouter>,
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('Login has zero serious/critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <main>
          <Login />
        </main>
      </MemoryRouter>,
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('Signup has zero serious/critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <main>
          <Signup />
        </main>
      </MemoryRouter>,
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('Explore has zero serious/critical axe violations after items load', async () => {
    const { container, getByText } = render(
      <MemoryRouter>
        <main>
          <Explore />
        </main>
      </MemoryRouter>,
    )
    await waitFor(() => expect(getByText('Black Leather Wallet')).toBeInTheDocument())
    await expectNoSeriousAxeViolations(container)
  })

  it('ReportItem has zero serious/critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <main>
          <ReportItem />
        </main>
      </MemoryRouter>,
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('Dashboard has zero serious/critical axe violations after loading', async () => {
    const { container, getByText } = render(
      <MemoryRouter>
        <main>
          <Dashboard />
        </main>
      </MemoryRouter>,
    )
    await waitFor(() => expect(getByText('Claim status update')).toBeInTheDocument())
    await expectNoSeriousAxeViolations(container)
  })

  it('Claims has zero serious/critical axe violations after loading', async () => {
    const { container, getAllByText } = render(
      <MemoryRouter>
        <main>
          <Claims />
        </main>
      </MemoryRouter>,
    )
    await waitFor(() => expect(getAllByText(/Black Leather Wallet/i).length).toBeGreaterThan(0))
    await expectNoSeriousAxeViolations(container)
  })

  it('Messages has zero serious/critical axe violations', async () => {
    const { container, getAllByText } = render(
      <MemoryRouter>
        <main>
          <Messages />
        </main>
      </MemoryRouter>,
    )
    await waitFor(() =>
      expect(getAllByText('Hi, is there a transit card inside?').length).toBeGreaterThan(0),
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('Modal dialog has zero serious/critical axe violations', async () => {
    const { container } = render(
      <Modal isOpen onClose={() => {}} title="Accessible Verification Modal">
        <p>Provide identifying details.</p>
      </Modal>,
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('AssistantPanel has zero serious/critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <AssistantPanel conversationId={null} />
      </MemoryRouter>,
    )
    await expectNoSeriousAxeViolations(container)
  })

  it('AIAssistant page has zero serious/critical axe violations', async () => {
    const { container, getByText } = render(
      <MemoryRouter>
        <main>
          <AIAssistant />
        </main>
      </MemoryRouter>,
    )
    await waitFor(() => expect(getByText('Wallet Search Help')).toBeInTheDocument())
    await expectNoSeriousAxeViolations(container)
  })

  it('ItemDetails page has zero serious/critical axe violations', async () => {
    const { container, getByText } = render(
      <MemoryRouter initialEntries={['/item/item-1']}>
        <Routes>
          <Route
            path="/item/:id"
            element={
              <main>
                <ItemDetails />
              </main>
            }
          />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(getByText('Black Leather Wallet')).toBeInTheDocument())
    await expectNoSeriousAxeViolations(container)
  })

  it('PageLayout shell with Navbar, skip link, and Footer has zero serious/critical axe violations', async () => {
    const { container } = render(
      <ThemeProvider>
        <MemoryRouter>
          <PageLayout>
            <Home />
          </PageLayout>
        </MemoryRouter>
      </ThemeProvider>,
    )
    await expectNoSeriousAxeViolations(container)
  })
})
