'use client'

import { Button } from '@/components/ui/button'
import { Toaster, toast } from '@/components/ui/toast'

const SAMPLES = [
  { type: 'success', title: 'Sample saved', description: 'It worked.' },
  { type: 'info', title: 'Sample information', description: 'Something worth knowing.' },
  { type: 'warning', title: 'Sample warning', description: 'Something to look at soon.' },
  { type: 'error', title: 'Sample error', description: 'It did not work. Try again.' },
]

export function ToastSamples() {
  return (
    <Toaster>
      <div className="flex flex-wrap gap-3">
        {SAMPLES.map((sample) => (
          <Button key={sample.type} variant="outline" onClick={() => toast.add(sample)}>
            Show {sample.type}
          </Button>
        ))}
        <Button
          variant="outline"
          onClick={() => {
            const id = toast.add({
              title: 'Sample removed',
              actionProps: { children: 'Undo', onClick: () => toast.close(id) },
            })
          }}
        >
          Show with an action
        </Button>
      </div>
    </Toaster>
  )
}
