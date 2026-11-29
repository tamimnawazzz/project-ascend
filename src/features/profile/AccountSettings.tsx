import { useState } from 'react'
import { Download, LogOut, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getSupabase } from '@/lib/supabase'
import { toAppError, unwrap } from '@/lib/errors'
import { useAuth } from '@/features/auth/context'

const CONFIRM_TEXT = 'DELETE MY ACCOUNT'

export function AccountSettings() {
  const { user, signOut } = useAuth()
  const [exporting, setExporting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)

  const exportData = async () => {
    setExporting(true)
    try {
      const data = unwrap(await getSupabase().rpc('export_my_data'))
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `ascend-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Export downloaded')
    } catch (err) {
      console.error('[account] export failed', err)
      toast.error(toAppError(err).message)
    } finally {
      setExporting(false)
    }
  }

  const deleteAccount = async () => {
    setDeleting(true)
    try {
      unwrap(await getSupabase().rpc('delete_my_account', { p_confirmation: confirm }))
      // The server session is gone; clear the local one too.
      await getSupabase().auth.signOut({ scope: 'local' })
      toast.success('Your account and all its data were deleted.')
    } catch (err) {
      console.error('[account] deletion failed', err)
      toast.error(toAppError(err).message)
      setDeleting(false)
    }
  }

  return (
    <section aria-labelledby="account-h" className="rounded-xl border bg-card p-5 md:p-6">
      <h2 id="account-h" className="font-medium">
        Account
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Signed in as {user?.email}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void signOut()}>
          <LogOut aria-hidden /> Sign out
        </Button>
        <Button variant="outline" onClick={() => void exportData()} disabled={exporting}>
          <Download aria-hidden /> {exporting ? 'Preparing…' : 'Export my data'}
        </Button>
        <Button variant="ghost" className="text-destructive" onClick={() => setDeleteOpen(true)}>
          <Trash2 aria-hidden /> Delete account
        </Button>
      </div>

      <Dialog
        open={deleteOpen}
        onOpenChange={(o) => {
          setDeleteOpen(o)
          if (!o) setConfirm('')
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              This permanently deletes your account and every goal, project, task, milestone and XP
              record. It cannot be undone. Export your data first if you want a copy.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="confirm-delete">
              Type <strong>{CONFIRM_TEXT}</strong> to confirm
            </Label>
            <Input
              id="confirm-delete"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="off"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={confirm !== CONFIRM_TEXT || deleting}
              onClick={() => void deleteAccount()}
            >
              {deleting ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
