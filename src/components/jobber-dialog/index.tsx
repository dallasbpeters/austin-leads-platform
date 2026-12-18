// oxlint-disable no-negated-condition func-style react-hooks/exhaustive-deps
'use client'
import JobberWorkRequestEmbed from '@/components/jobber-work-request-embed'
import LeadCaptureForm from '@/components/lead-capture-form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { trackAnalyticsEvent } from '@/lib/analytics/client'
import { cn } from '@/lib/utils'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

// Floating-action-button positioning for the bottom-right corner.
const FAB_CLASSES = 'fixed right-5 bottom-5 z-50 size-14 rounded-(--radius-button) sm:right-6 sm:bottom-6'

interface JobberDialogProps {
  buttonLabel?: string
  title?: string
  // When provided, the dialog opens this specific Jobber work request form
  // directly instead of the default lead-capture form.
  formId?: string
  context?: Record<string, string>
  // Optional leading icon rendered inside the trigger button.
  icon?: ReactNode
  // Render an icon-only trigger; buttonLabel is used as the accessible label.
  iconOnly?: boolean
  // Pin the trigger as a floating action button in the bottom-right corner.
  fixed?: boolean
  triggerClassName?: string
  variant?: 'default' | 'inverse' | 'secondary' | 'tertiary'
}

export function JobberDialog({
  buttonLabel = 'Book a Service',
  title = 'Book a Service',
  formId,
  context,
  icon,
  iconOnly = false,
  fixed = false,
  triggerClassName,
  variant = 'tertiary',
}: JobberDialogProps) {
  const [open, setOpen] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const pathname = usePathname()

  /*
   * The floating button lives in the site layout, so it stays mounted when the
   * page changes. Close the dialog on a new page, such as /thank-you after a
   * sent request, and start the form fresh next time.
   */
  useEffect(() => {
    setOpen(false)
    setIsReady(false)
  }, [pathname])

  const analyticsParams = useMemo(
    () => ({
      form_id: 'jobber_dialog',
      button_label: buttonLabel,
      lead_type: context?.sourceType || 'consultation',
      source_section: context?.sourceSection || 'unknown',
      site_slug: context?.siteSlug || 'unknown',
      page_path: context?.pagePath || (typeof window !== 'undefined' ? window.location.pathname : '/unknown'),
    }),
    [buttonLabel, context?.sourceType, context?.sourceSection, context?.siteSlug, context?.pagePath],
  )

  const handleOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next)
      if (next) {
        trackAnalyticsEvent('lead_form_dialog_opened', analyticsParams)
      } else {
        trackAnalyticsEvent('lead_form_dialog_closed', analyticsParams)
      }
    },
    [analyticsParams],
  )

  /*
   * While the dialog is open, the overlay covers the trigger. On a phone, a quick
   * second tap on the trigger lands on the overlay, and Radix closes the dialog.
   * Keep the dialog open when a tap outside it lands on the trigger.
   */
  const handlePointerDownOutside = useCallback((event: CustomEvent<{ originalEvent: PointerEvent }>) => {
    const trigger = triggerRef.current?.getBoundingClientRect()
    const { clientX, clientY } = event.detail.originalEvent
    if (
      trigger &&
      clientX >= trigger.left &&
      clientX <= trigger.right &&
      clientY >= trigger.top &&
      clientY <= trigger.bottom
    ) {
      event.preventDefault()
    }
  }, [])

  useEffect(() => {
    if (open && !isReady) {
      const timer = setTimeout(() => setIsReady(true), 50)
      return () => clearTimeout(timer)
    }
  }, [open, isReady])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger ref={triggerRef} asChild>
        <Button
          variant={variant}
          size={iconOnly ? 'icon' : 'default'}
          aria-label={iconOnly ? buttonLabel : undefined}
          className={cn(fixed && FAB_CLASSES, triggerClassName)}
        >
          {icon}
          {iconOnly ? null : buttonLabel}
        </Button>
      </DialogTrigger>
      <DialogContent
        onPointerDownOutside={handlePointerDownOutside}
        className="grid max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-4 sm:max-w-3xl sm:p-6"
      >
        <DialogHeader className="mb-2 pr-8">
          <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto">
          {isReady &&
            (formId ? <JobberWorkRequestEmbed formId={formId} /> : <LeadCaptureForm context={context} />)}
        </div>
      </DialogContent>
    </Dialog>
  )
}
