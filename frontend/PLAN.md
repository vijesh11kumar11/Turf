# Frontend Refactor Plan (No functional changes)

Goal: Split large screens into modular, typed, testable units while preserving behavior, styling, navigation, and public APIs.

Scope targets first iteration:
- PostUploadScreen
- ChatConversationScreen
- OwnerLayoutScreen
- CreateSlotsScreen.new

General constraints:
- No functional changes; public props and route params remain identical.
- Keep styles and classNames/keys intact to avoid visual diffs (StyleSheet keys preserved where feasible).
- Avoid deleting logic; only remove clearly dead/commented code after verifying unused.
- Do not introduce context unless already present; pass only required props.

## Shared structure

- Container components handle data orchestration, permissions, side-effects, navigation, and API calls.
- Presentational components are pure UI with props; wrap with React.memo when stable props.
- Shared logic extracted into hooks/; pure helpers into utils/.
- Strengthen types of new component props; keep route types stable in `types/navigation`.
- Memoize expensive selectors (useMemo/useCallback) and lists; FlatList item components memoized.

---

## 1) PostUploadScreen

Current features:
- Post vs Reel toggle; permission requests
- Pick from gallery / camera (platform-aware)
- Web file handling vs native file
- Caption input with char counter; media preview; desktop vs mobile layout
- Upload with auth token, role-based endpoint, caption/username/userRole

Proposed files:
- screens/PostUploadScreen.tsx (container, keeps route API)
- components/PostUpload/Header.tsx (back, title, home, share button)
- components/PostUpload/TypeSelector.tsx (post/reel toggle)
- components/PostUpload/MediaPicker.tsx (placeholder + change; mobile+desktop variants if needed)
- components/PostUpload/CaptionInput.tsx (input + counter)
- components/PostUpload/OptionsList.tsx (location/tag placeholders)
- hooks/usePostUpload.ts (permissions, pick/take, upload, state for media/description/contentType/isUploading)
- utils/file.ts (toBlobFileWeb(uri, name, mime), buildFormData(media, fields, platform))

Behavior preservation:
- Same alerts, field names, endpoint selection, headers, timeouts
- Same style values, keys preserved for top-level components; nested presentational can replicate styles

Performance & a11y:
- React.memo for presentational parts (TypeSelector, MediaPicker, CaptionInput)
- useCallback for handlers; Animated retained for mobile

Tests (stubs initially):
- hooks/__tests__/usePostUpload.test.ts: verifies endpoint selection by role and form-data field names

---

## 2) ChatConversationScreen

Current features:
- Fetch messages via polling (3s), send message
- Render text and shared_post message with preview image; robust image URL resolution
- Header with back and participant name; input area with send button state

Proposed files:
- screens/ChatConversationScreen.tsx (container)
- components/Chat/ChatHeader.tsx (title/back)
- components/Chat/MessageList.tsx (FlatList wrapper)
- components/Chat/MessageItem.tsx (text bubble)
- components/Chat/SharedPostMessage.tsx (shared post card)
- components/Chat/MessageInput.tsx (multiline + send)
- hooks/useChatMessages.ts (ownerId resolution, fetch/poll, sendMessage, loading/sending)
- utils/media.ts (getImageUrl(mediaUrl, API_BASE_URL))

Behavior preservation:
- Keep navigation targets and params; keep polling interval; retain dev logs where useful

Performance & a11y:
- Memoize MessageItem; keyExtractor stable; avoid re-renders via useCallback

Tests (stubs initially):
- hooks/__tests__/useChatMessages.test.ts: polling cadence and append new message shape
- utils/__tests__/media.test.ts: getImageUrl cases

---

## 3) OwnerLayoutScreen

Current features:
- Enable/disable layout; fetch units; filter by sport
- Canvas interactions with debounced persist for move/resize
- Generate slots for selected; bulk close/open; cascade toggle for bundles
- Apply templates; heatmap toggle; pricing preview modal

Proposed files:
- screens/OwnerLayoutScreen.tsx (container; keeps FieldCanvas/LegendBar/PricingPreviewModal usage)
- components/OwnerLayout/Toolbar.tsx (enable toggle, template applier, sport filter chips, heatmap)
- components/OwnerLayout/ActionsBar.tsx (Gen Slots, Close, Open, Price?, cascade toggle for bundles)
- components/OwnerLayout/UnitsList.tsx (FlatList of UnitCard)
- hooks/useOwnerLayout.ts (authHeaders, fetchUnits, layoutEnabled toggle, applyTemplate, sport filter, debounced persistMove/persistResize)
- utils/auth.ts add getAuthHeaders() if not already present

Behavior preservation:
- Preserve API endpoints and bodies, debounce intervals, toast/alerts
- Keep existing `useLayoutUnits` integration and FieldCanvas props

Performance:
- Debounce already used; memoize derived canvasUnits by sport; memoize actions callbacks

Tests (stubs):
- hooks/__tests__/useOwnerLayout.test.ts: toggle enable, template apply orchestration

---

## 4) CreateSlotsScreen.new

Current features:
- Modes: today/tomorrow/week/custom
- Week planner with non-overlapping ranges; derived end date from start; day chips; validations
- Durations, eveningCutoff, closed hours; single-day vs pattern pricing; submit builds body shape

Proposed files:
- screens/CreateSlotsScreen.new.tsx (container)
- components/Slots/ModeSelector.tsx
- components/Slots/DateInputs.tsx (start/end inputs, computed end for week)
- components/Slots/WeekRangesManager.tsx (list, add/remove, day chips)
- components/Slots/DurationsSelector.tsx
- components/Slots/ClosedHoursGrid.tsx
- components/Slots/PricingSingleDay.tsx
- components/Slots/PricingPattern.tsx
- components/Slots/SubmitBar.tsx
- hooks/useSlotGenerationForm.ts (all state, helpers, computed values, validators, submit body construction)
- utils/date.ts (formatters, addDays)

Behavior preservation:
- Maintain exact request body keys/shape per mode; same alerts; default values

Performance & a11y:
- Memoize derived week dates; keep controls accessible labels the same as current placeholders

Tests (stubs):
- hooks/__tests__/useSlotGenerationForm.test.ts: week end computation, overlap prevention, request body by mode

---

## Cross-cutting

- Keep environment and API base resolution as-is (`API_BASE_URL`, `process.env.EXPO_PUBLIC_API_BASE` where used)
- Strengthen component prop types in new components; reuse existing types in `types/`
- Prefer co-locating styles inside presentational components; keep key names to avoid visual diffs
- Add React.memo to all presentational components that receive stable props

## Suggested incremental commit sequence

1) docs(refactor): add PLAN.md for modularization (no code changes)
2) refactor(post-upload): extract usePostUpload hook (no functional change)
3) refactor(post-upload): split Header/TypeSelector/MediaPicker/CaptionInput/OptionsList
4) refactor(chat): extract utils/media.getImageUrl and useChatMessages hook
5) refactor(chat): split ChatHeader/MessageList/MessageItem/SharedPostMessage/MessageInput
6) refactor(owner-layout): extract useOwnerLayout hook (debounced persist preserved)
7) refactor(owner-layout): split Toolbar/ActionsBar/UnitsList
8) refactor(slots): extract useSlotGenerationForm hook
9) refactor(slots): split UI components (ModeSelector, WeekRangesManager, etc.)
10) test(stubs): add minimal hook tests to lock behavior

## Risk notes
- Platform-specific file handling (web vs native) in PostUpload: preserve existing blob/File creation and FormData keys.
- Debounced updates in OwnerLayout must not fire extra API calls; keep debounce interval 600ms.
- Week range overlap and clamping logic in CreateSlotsScreen is nuanced; move as-is into hook with unit tests.
- Message image URL resolution must remain backward compatible with all three URL shapes.
