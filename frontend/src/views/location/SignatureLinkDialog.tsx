import { useEffect, useState } from 'react'
import Dialog from '@/components/ui/Dialog'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Spinner from '@/components/ui/Spinner'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import {
    apiCreateSignatureLink,
    apiRevokeSignatureLink,
} from '@/services/LocationService'
import { formatDateTime } from './shared'
import type { SignatureLink } from '@/@types/location'

type SignatureLinkDialogProps = {
    open: boolean
    onClose: () => void
    reservationId: number
    reservationNumber: string
    clientName: string | null
    clientPhone: string | null
    agencyName: string | null
}

/** `wa.me` expects digits only, with the country code replacing the leading 0. */
const whatsappNumber = (phone: string | null): string | null => {
    if (!phone) {
        return null
    }

    const digits = phone.replace(/\D/g, '')

    if (!digits) {
        return null
    }

    return digits.startsWith('0') ? `212${digits.slice(1)}` : digits
}

const SignatureLinkDialog = ({
    open,
    onClose,
    reservationId,
    reservationNumber,
    clientName,
    clientPhone,
    agencyName,
}: SignatureLinkDialogProps) => {
    const [link, setLink] = useState<SignatureLink | null>(null)
    const [loading, setLoading] = useState(false)
    const [revoking, setRevoking] = useState(false)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        if (!open) {
            return
        }

        let active = true
        setLink(null)
        setFailed(false)
        setLoading(true)

        apiCreateSignatureLink(reservationId)
            .then((generated) => {
                if (active) {
                    setLink(generated)
                }
            })
            .catch(() => {
                if (active) {
                    setFailed(true)
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })

        return () => {
            active = false
        }
    }, [open, reservationId])

    const url = link
        ? `${window.location.origin}${link.path}`
        : ''

    const copy = async () => {
        if (!url) {
            return
        }

        try {
            await navigator.clipboard.writeText(url)
            toast.push(
                <Notification type="success" title="Lien copié" />,
            )
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title="Impossible de copier le lien"
                />,
            )
        }
    }

    const openLink = () => {
        if (url) {
            window.open(url, '_blank', 'noopener,noreferrer')
        }
    }

    const shareOnWhatsApp = () => {
        const number = whatsappNumber(clientPhone)

        if (!number || !url) {
            return
        }

        const message = [
            `Bonjour ${clientName ?? ''}`.trim() + ',',
            `voici le lien pour signer en ligne votre contrat de location ${reservationNumber}${agencyName ? ` (${agencyName})` : ''} :`,
            url,
        ].join('\n')

        window.open(
            `https://wa.me/${number}?text=${encodeURIComponent(message)}`,
            '_blank',
            'noopener,noreferrer',
        )
    }

    const revoke = async () => {
        setRevoking(true)

        try {
            await apiRevokeSignatureLink(reservationId)
            toast.push(
                <Notification type="success" title="Lien révoqué" />,
            )
            onClose()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title="Impossible de révoquer le lien"
                />,
            )
        } finally {
            setRevoking(false)
        }
    }

    return (
        <Dialog isOpen={open} onClose={onClose} width={560}>
            <h5 className="mb-2 text-base font-bold dark:text-gray-100">
                Signature en ligne
            </h5>
            <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">
                Envoyez ce lien au client. Il pourra lire le contrat et signer
                depuis son téléphone. Un nouveau lien remplace le précédent.
            </p>

            {loading ? (
                <div className="flex items-center justify-center py-10">
                    <Spinner />
                </div>
            ) : failed ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    Le lien n’a pas pu être créé. Le contrat est peut-être déjà
                    signé, ou la signature en ligne est désactivée dans les
                    paramètres de location.
                </div>
            ) : link ? (
                <div className="space-y-4">
                    <div>
                        <label
                            htmlFor="signature-link"
                            className="mb-1 block text-sm font-medium"
                        >
                            Lien de signature
                        </label>
                        <Input
                            id="signature-link"
                            readOnly
                            value={url}
                            onFocus={(event) => event.currentTarget.select()}
                        />
                        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                            Valable jusqu’au{' '}
                            {formatDateTime(link.expires_at)}.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <Button variant="solid" size="sm" onClick={copy}>
                            Copier le lien
                        </Button>
                        <Button variant="default" size="sm" onClick={openLink}>
                            Ouvrir
                        </Button>
                        {whatsappNumber(clientPhone) ? (
                            <Button
                                variant="default"
                                size="sm"
                                onClick={shareOnWhatsApp}
                            >
                                Envoyer par WhatsApp
                            </Button>
                        ) : null}
                    </div>

                    <div className="flex items-center justify-between border-t border-gray-200 pt-3 dark:border-gray-700">
                        <button
                            type="button"
                            className="text-xs font-medium text-red-600 hover:underline"
                            onClick={revoke}
                            disabled={revoking}
                        >
                            Révoquer le lien
                        </button>
                        <Button
                            variant="subtle"
                            size="sm"
                            onClick={onClose}
                        >
                            Fermer
                        </Button>
                    </div>
                </div>
            ) : null}
        </Dialog>
    )
}

export default SignatureLinkDialog
