import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import dayjs from 'dayjs'
import Button from '@/components/ui/Button'
import Spinner from '@/components/ui/Spinner'
import { LiChevronLeft, LiPrinter } from '@/icons'
import { apiGetReservationContract } from '@/services/LocationService'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'
import { formatDate, formatDateTime } from './shared'
import { CONDITIONS } from './contractConditions'
import ContractAtlas from './ContractAtlas'
import SignatureLinkDialog from './SignatureLinkDialog'
import type { Client, ReservationContract } from '@/@types/location'
import './ReservationInvoice.css'

/**
 * Printable "Contrat de location" for a reservation, mirroring the
 * contract template (resources/views/contracts/contrat-location.html).
 * Two A4 portrait pages: the rental form + the 12 general conditions.
 */

const EMPTY = ''

const txt = (value: string | number | null | undefined): string =>
    value === null || value === undefined || value === ''
        ? EMPTY
        : String(value)

/** Plain amount printed next to the agency's currency suffix on the document. */
const amount = (value: number | null | undefined): string =>
    value === null || value === undefined
        ? EMPTY
        : Number(value).toLocaleString('fr-FR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
          })

const kms = (value: number | null | undefined): string =>
    value === null || value === undefined
        ? EMPTY
        : `${Number(value).toLocaleString('fr-FR')} km`

const datePart = (
    value: string | null | undefined,
    unit: 'DD' | 'MM' | 'YYYY',
): string => (value ? dayjs(value).format(unit) : EMPTY)

const timePart = (value: string | null | undefined): string =>
    value ? dayjs(value).format('HH:mm') : EMPTY

const splitName = (full: string | null | undefined) => {
    if (!full) {
        return { nom: EMPTY, prenom: EMPTY }
    }
    const parts = full.trim().split(/\s+/)
    if (parts.length === 1) {
        return { nom: parts[0], prenom: EMPTY }
    }
    return {
        prenom: parts.slice(0, -1).join(' '),
        nom: parts[parts.length - 1],
    }
}

const methodLabel: Record<string, string> = {
    cash: 'Espèces',
    card: 'Carte',
    transfer: 'Virement',
}

type DriverFields = {
    nom: string
    prenom: string
    naissance: string
    lieuNaissance: string
    adresse: string
    telephone: string
    permis: string
    permisDelivreLe: string
    permisDelivreA: string
    passeport: string
    passeportDelivreLe: string
    passeportDelivreA: string
    cin: string
    cinValable: string
    entreeMaroc: string
}

const buildDriver = (
    client: Client | null,
    fallback: {
        name: string | null
        phone: string | null
        cin: string | null
        passport: string | null
        license: string | null
    },
    permitIssuedAt: string = EMPTY,
    permitIssuedOn: string = EMPTY,
): DriverFields => {
    const split = splitName(fallback.name)

    return {
        nom: txt(client?.last_name) || split.nom,
        prenom: txt(client?.first_name) || split.prenom,
        naissance: client?.birth_date ? formatDate(client.birth_date) : EMPTY,
        lieuNaissance: txt(client?.birth_place),
        adresse:
            [client?.address, client?.city, client?.country]
                .filter(Boolean)
                .join(', ') || EMPTY,
        telephone: txt(client?.phone) || txt(fallback.phone),
        permis: txt(client?.driving_license_number) || txt(fallback.license),
        permisDelivreLe: permitIssuedOn,
        permisDelivreA: permitIssuedAt,
        passeport: txt(client?.passport_number) || txt(fallback.passport),
        passeportDelivreLe: EMPTY,
        passeportDelivreA: EMPTY,
        cin: txt(client?.cin) || txt(fallback.cin),
        cinValable: EMPTY,
        entreeMaroc: EMPTY,
    }
}

const DriverCell = ({ driver }: { driver: DriverFields }) => (
    <td>
        <div className="field-block">
            <div className="field-row">
                <span className="fl">Nom</span>
                <div className="fd">{driver.nom}</div>
            </div>
            <div className="field-row">
                <span className="fl">Prénom</span>
                <div className="fd">{driver.prenom}</div>
            </div>
            <div className="field-row-split">
                <div className="fhalf">
                    <span className="fl">Né(e) le</span>
                    <div className="fd">{driver.naissance}</div>
                </div>
                <div className="fhalf">
                    <span className="fl">à</span>
                    <div className="fd">{driver.lieuNaissance}</div>
                </div>
            </div>
            <div className="field-row">
                <span className="fl">Adresse du maroc</span>
                <div className="fd">{driver.adresse}</div>
            </div>
            <div
                className="field-row"
                style={{ borderBottom: '1pt dotted #aaa', height: '3mm' }}
            />
            <div className="field-row">
                <span className="fl">Téléphone</span>
                <div className="fd">{driver.telephone}</div>
            </div>
            <div className="field-row">
                <span className="fl">Permis de conduire N°</span>
                <div className="fd">{driver.permis}</div>
            </div>
            <div className="field-row-split">
                <div className="fhalf">
                    <span className="fl">Délivré le</span>
                    <div className="fd">{driver.permisDelivreLe}</div>
                </div>
                <div className="fhalf">
                    <span className="fl">à</span>
                    <div className="fd">{driver.permisDelivreA}</div>
                </div>
            </div>
            <div className="field-row">
                <span className="fl">Passeport</span>
                <div className="fd">{driver.passeport}</div>
            </div>
            <div className="field-row-split">
                <div className="fhalf">
                    <span className="fl">Délivré le</span>
                    <div className="fd">{driver.passeportDelivreLe}</div>
                </div>
                <div className="fhalf">
                    <span className="fl">à</span>
                    <div className="fd">{driver.passeportDelivreA}</div>
                </div>
            </div>
            <div className="field-row">
                <span className="fl">CIN N°</span>
                <div className="fd">{driver.cin}</div>
            </div>
            <div className="field-row">
                <span className="fl">Valable jusqu'au</span>
                <div className="fd">{driver.cinValable}</div>
            </div>
            <div className="field-row">
                <span className="fl">Numéro et date d'entrée au maroc</span>
                <div className="fd">{driver.entreeMaroc}</div>
            </div>
        </div>
    </td>
)


const ReservationInvoice = () => {
    const { id } = useParams()
    const navigate = useNavigate()
    const goToListe = () => navigate(`${APPS_PREFIX_PATH}/reservations/liste`)

    const [contract, setContract] = useState<ReservationContract | null>(null)
    const [loading, setLoading] = useState(true)
    const [failed, setFailed] = useState(false)
    const [signDialogOpen, setSignDialogOpen] = useState(false)

    useEffect(() => {
        if (!id) {
            setFailed(true)
            setLoading(false)
            return
        }
        let active = true
        setLoading(true)
        setFailed(false)
        setContract(null)
        apiGetReservationContract(Number(id))
            .then((res) => {
                if (active) {
                    setContract(res)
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
    }, [id])

    if (loading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <Spinner />
            </div>
        )
    }

    if (failed || !contract) {
        return (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-4 text-center">
                <h5 className="dark:text-gray-100">Reservation not found</h5>
                <p className="text-sm text-gray-400 dark:text-gray-500">
                    It may have been deleted or you don't have access to it.
                </p>
                <Button onClick={goToListe}>Back to reservations</Button>
            </div>
        )
    }

    const {
        reservation,
        agency,
        car,
        primary_client,
        secondary_client,
        payments,
        mileage,
        signature,
    } = contract

    // ── Company / letterhead ────────────────────────────────────────────
    const brandName = (agency?.name ?? '').trim()
    const brandParts = brandName.split(/\s+/)
    const brandFirst = brandParts[0] ?? ''
    const brandRest = brandParts.slice(1).join(' ')
    const footerAddress = agency?.address?.trim() ?? ''

    // The printed unit suffix ("DH" by default) follows the agency currency.
    const currencySymbol = agency?.currency?.symbol || 'DH'

    // ── Vehicle ─────────────────────────────────────────────────────────
    const marque = txt(car?.brand)
    const immatriculation =
        txt(car?.registration_number) ||
        txt(reservation.car?.registration_number)

    // ── Duration ────────────────────────────────────────────────────────
    const pickup = reservation.pickup_datetime
    const dropoff = reservation.expected_return_datetime

    // ── Drivers ─────────────────────────────────────────────────────────
    const pickupLocation = txt(reservation.pickup_location)
    const pickupDateTime = formatDateTime(pickup)
    const driver1 = buildDriver(primary_client, reservation.primary_driver, pickupLocation, pickupDateTime)
    const driver2 = buildDriver(secondary_client, reservation.secondary_driver, pickupLocation, pickupDateTime)
    const depart = {
        j: datePart(pickup, 'DD'),
        m: datePart(pickup, 'MM'),
        a: datePart(pickup, 'YYYY'),
        label: formatDateTime(pickup),
    }
    const retour = {
        j: datePart(dropoff, 'DD'),
        m: datePart(dropoff, 'MM'),
        a: datePart(dropoff, 'YYYY'),
        label: formatDateTime(dropoff),
    }

    // ── Delivery / collection ───────────────────────────────────────────
    const livraisonLieu = txt(reservation.pickup_location)
    const recuperationLieu = txt(reservation.return_location)
    const livraisonHeure = timePart(pickup)
    const recuperationHeure = timePart(dropoff)

    // ── Pricing ─────────────────────────────────────────────────────────
    const prixJour = amount(reservation.daily_rate)
    const nbJours = txt(reservation.rental_days)
    const kmAdditionnel =
        mileage.extra_fee > 0
            ? `${amount(mileage.extra_fee)} ${currencySymbol}`
            : EMPTY

    // ── Financials ──────────────────────────────────────────────────────
    const netLocation = amount(reservation.subtotal)
    const fraisLivraison = EMPTY
    const tva = amount(reservation.tax_amount)
    const caution = amount(reservation.deposit_amount)
    const franchise = amount(reservation.franchise_amount)
    const total = amount(reservation.total_amount)
    const modeReglement = payments[0]
        ? (methodLabel[payments[0].method] ?? txt(payments[0].method))
        : EMPTY

    // ── Inspection / signature ──────────────────────────────────────────
    const kmDepart = kms(reservation.pickup_mileage)
    const kmArrivee = kms(reservation.return_mileage)
    const faitLe = formatDate(
        reservation.created_at ?? new Date().toISOString(),
    )

    const footer = (
        <div className="footer">
            <span>{footerAddress}</span>
            {agency?.name ? <strong>{agency.name}</strong> : null}
        </div>
    )

    const canSignOnline =
        Boolean(agency?.digital_signature_enabled) && !signature.signed

    const documentToolbar = (
        <>
            <div className="mx-auto mb-4 flex max-w-[1000px] flex-wrap items-center justify-between gap-3 print:hidden">
                <Button
                    variant="subtle"
                    size="sm"
                    icon={<LiChevronLeft />}
                    onClick={goToListe}
                >
                    Back to reservations
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                    {signature.signed ? (
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                            Signé en ligne
                            {signature.signer_name
                                ? ` · ${signature.signer_name}`
                                : ''}
                        </span>
                    ) : null}
                    {canSignOnline ? (
                        <Button
                            variant="default"
                            size="sm"
                            onClick={() => setSignDialogOpen(true)}
                        >
                            Signature en ligne
                        </Button>
                    ) : null}
                    <Button
                        variant="solid"
                        size="sm"
                        icon={<LiPrinter />}
                        onClick={() => window.print()}
                    >
                        Print
                    </Button>
                </div>
            </div>

            <SignatureLinkDialog
                open={signDialogOpen}
                onClose={() => setSignDialogOpen(false)}
                reservationId={reservation.id}
                reservationNumber={reservation.reservation_number}
                clientName={
                    primary_client?.full_name ||
                    reservation.primary_driver.name
                }
                clientPhone={
                    primary_client?.phone || reservation.primary_driver.phone
                }
                agencyName={agency?.name ?? null}
            />
        </>
    )

    // The layout is assigned to the agency by an administrator; an agency user
    // cannot switch it from this page.
    if ((agency?.invoice_template?.slug ?? 'classic') === 'atlas') {
        return (
            <div className="min-h-screen overflow-x-auto bg-gray-100 px-4 py-6 print:overflow-visible print:bg-white print:p-0 dark:bg-gray-900">
                {documentToolbar}
                <ContractAtlas contract={contract} />
            </div>
        )
    }

    return (
        <div className="min-h-screen overflow-x-auto bg-gray-100 px-4 py-6 print:overflow-visible print:bg-white print:p-0 dark:bg-gray-900">
            {documentToolbar}

            <div className="reservation-contract">
                {/* ═══════════════════════ PAGE 1 — CONTRAT ══════════════ */}
                <div className="page">
                    <div className="contract-header">
                        <div>
                            {brandName ? (
                                <div className="logo">
                                    <span>{brandFirst}</span>
                                    {brandRest ? ` ${brandRest}` : ''}
                                    <sup>®</sup>
                                </div>
                            ) : null}
                            <div className="company-info">
                                {agency?.name ? (
                                    <strong>{agency.name}</strong>
                                ) : null}
                                {agency?.phone ? (
                                    <>
                                        <br />
                                        {agency.phone}
                                    </>
                                ) : null}
                                {agency?.email ? (
                                    <>
                                        <br />
                                        {agency.email}
                                    </>
                                ) : null}
                            </div>
                        </div>
                        <div className="header-right">
                            <div className="tagline">
                                Conduisez vers de
                                <br />
                                nouvelles expériences
                            </div>
                            <div className="contract-title">
                                Contrat de location
                            </div>
                        </div>
                    </div>

                    {/* VEHICLE BAND */}
                    <div className="vehicle-band">
                        <div className="vb-item">
                            <span className="vb-label">Marque :</span>
                            <div className="vb-dots">{marque}</div>
                        </div>
                        <div className="vb-sep" />
                        <div className="vb-item">
                            <span className="vb-label">
                                N° d'Immatriculation :
                            </span>
                            <div className="vb-dots">{immatriculation}</div>
                        </div>
                    </div>

                    <div className="section-title">Locataire</div>

                    {/* DRIVERS TABLE */}
                    <table className="driver-table">
                        <thead>
                            <tr>
                                <th>1er Conducteur</th>
                                <th>2ème Conducteur</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <DriverCell driver={driver1} />
                                <DriverCell driver={driver2} />
                            </tr>
                        </tbody>
                    </table>

                    {/* BOTTOM GRID */}
                    <div className="bottom-grid">
                        {/* TOP ROW — left blocks (Durée → Net location) | inspection image */}
                        <div className="bottom-top">
                            <div className="col-left">
                                <table className="mini-table">
                                    <thead>
                                        <tr>
                                            <th
                                                className="th-blank"
                                                style={{ width: '18%' }}
                                            />
                                            <th style={{ width: '11%' }}>J</th>
                                            <th style={{ width: '11%' }}>M</th>
                                            <th style={{ width: '16%' }}>A</th>
                                            <th>Durée de location</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td className="row-label">
                                                Départ
                                            </td>
                                            <td>{depart.j}</td>
                                            <td>{depart.m}</td>
                                            <td>{depart.a}</td>
                                            <td className="td-left">
                                                {depart.label}
                                            </td>
                                        </tr>
                                        <tr>
                                            <td className="row-label">
                                                Retour
                                            </td>
                                            <td>{retour.j}</td>
                                            <td>{retour.m}</td>
                                            <td>{retour.a}</td>
                                            <td className="td-left">
                                                {retour.label}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>

                                <table className="mini-table">
                                    <thead>
                                        <tr>
                                            <th
                                                className="th-blank"
                                                style={{ width: '26%' }}
                                            />
                                            <th>Lieu</th>
                                            <th style={{ width: '28%' }}>
                                                Heure
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td className="row-label">
                                                Livraison
                                            </td>
                                            <td className="td-left">
                                                {livraisonLieu}
                                            </td>
                                            <td>{livraisonHeure}</td>
                                        </tr>
                                        <tr>
                                            <td className="row-label">
                                                Récupération
                                            </td>
                                            <td className="td-left">
                                                {recuperationLieu}
                                            </td>
                                            <td>{recuperationHeure}</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <div className="dotted-box">
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Prix / jour (300 km / jr)
                                        </span>
                                        <div className="dotted-fill">
                                            {prixJour}
                                        </div>
                                    </div>
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Nombre de jours
                                        </span>
                                        <div className="dotted-fill">
                                            {nbJours}
                                        </div>
                                    </div>
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Kilométrage additionnel (
                                            {mileage.fee_per_km} {currencySymbol}{' '}
                                            / km)
                                        </span>
                                        <div className="dotted-fill">
                                            {kmAdditionnel}
                                        </div>
                                    </div>
                                </div>

                                <div className="dotted-box">
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Net location
                                        </span>
                                        <div className="dotted-fill">
                                            {netLocation}
                                        </div>
                                        <span className="dotted-dh">
                                            {currencySymbol}
                                        </span>
                                    </div>
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Frais de livraison / Reprise
                                        </span>
                                        <div className="dotted-fill">
                                            {fraisLivraison}
                                        </div>
                                        <span className="dotted-dh">
                                            {currencySymbol}
                                        </span>
                                    </div>
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            TVA{' '}
                                            {Math.round(
                                                (reservation.tax_rate ?? 0) *
                                                    100,
                                            )}
                                            %
                                        </span>
                                        <div className="dotted-fill">{tva}</div>
                                        <span className="dotted-dh">
                                            {currencySymbol}
                                        </span>
                                    </div>
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Caution
                                        </span>
                                        <div className="dotted-fill">
                                            {caution}
                                        </div>
                                        <span className="dotted-dh">
                                            {currencySymbol}
                                        </span>
                                    </div>
                                    <div className="dotted-row">
                                        <span className="line-lbl">
                                            Franchise
                                        </span>
                                        <div className="dotted-fill">
                                            {franchise}
                                        </div>
                                        <span className="dotted-dh">
                                            {currencySymbol}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* RIGHT COLUMN — inspection image spans the left blocks */}
                            <div className="col-right">
                                <div className="right-image-container">
                                    <div className="image-border-wrapper">
                                        <img
                                            src="/img/invoice/carinspection.jpg"
                                            alt="Contract visual / diagramme"
                                            onError={(event) => {
                                                event.currentTarget.style.display =
                                                    'none'
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* BOTTOM ROW — Total Général | Km */}
                        <div className="bottom-bottom">
                            <div className="col-left">
                                <div className="total-box">
                                    <div className="total-row">
                                        <span className="total-lbl">
                                            Total Général
                                        </span>
                                        <div className="total-fill">
                                            {total}
                                        </div>
                                        <span className="total-dh">
                                            {currencySymbol}
                                        </span>
                                    </div>
                                    <div className="total-row">
                                        <span className="total-lbl">
                                            Mode de règlement
                                        </span>
                                        <div className="total-fill">
                                            {modeReglement}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="col-right">
                                <div className="total-box">
                                    <div className="total-row">
                                        <span className="total-lbl">
                                            Km départ
                                        </span>
                                        <div className="total-fill">
                                            {kmDepart}
                                        </div>
                                    </div>
                                    <div className="total-row">
                                        <span className="total-lbl">
                                            Km arrivée
                                        </span>
                                        <div className="total-fill">
                                            {kmArrivee}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="legal">
                        Le client est seul responsable des violations du code de
                        la route.
                        <br />
                        Je reconnais pris connaissance des conditions générales
                        de location
                        <br /> au verso et accepté de m'y confirmer.
                    </div>

                    <div className="sig-row">
                        <div className="sig-item">
                            <span className="sig-label">Fait le :</span>
                            <div className="sig-line sig-line-date">{faitLe}</div>
                        </div>
                        <div className="sig-item sig-item-signature">
                            <span className="sig-label">Le loueur :</span>
                            {agency?.signature || agency?.stamp ? (
                                <div className="sig-signed">
                                    <div
                                        className={`sig-artwork${agency?.stamp ? ' has-stamp' : ''}`}
                                    >
                                        {agency?.signature ? (
                                            <img
                                                className="sig-image"
                                                src={agency.signature}
                                                alt="Signature de l'agence"
                                            />
                                        ) : null}
                                        {agency?.stamp ? (
                                            <img
                                                className="stamp-image"
                                                src={agency.stamp}
                                                alt="Cachet de l'agence"
                                            />
                                        ) : null}
                                    </div>
                                </div>
                            ) : (
                                <div className="sig-line" />
                            )}
                        </div>
                        <div className="sig-item sig-item-signature sig-item-client">
                            <span className="sig-label">Le locataire :</span>
                            {signature.signed && signature.image ? (
                                <div className="sig-signed">
                                    <img
                                        className="sig-image"
                                        src={signature.image}
                                        alt="Signature du locataire"
                                    />
                                    <span className="sig-caption">
                                        {[signature.signer_name, signature.signed_at
                                            ? formatDateTime(signature.signed_at)
                                            : null]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </div>
                            ) : (
                                <div className="sig-line" />
                            )}
                        </div>
                    </div>

                    {footer}
                </div>

                {/* ═══════════════════ PAGE 2 — CONDITIONS ══════════════ */}
                <div className="page">
                    <div className="cond-title">
                        CONDITIONS GENERALES DE LOCATION
                    </div>

                    <p className="cond-intro">
                        Le présent contrat a été établi et prend date comme
                        indiqué au verso. Il engage l'agence qui sera appelée «
                        le loueur » et la personne, Société ou compagnie par qui
                        est signé ce contrat, qui sera dénommée « le locataire
                        ».
                    </p>

                    {CONDITIONS.map((condition) => (
                        <p className="article" key={condition.num}>
                            <span className="art-num">{condition.num}</span>{' '}
                            <span className="art-body">{condition.body}</span>
                        </p>
                    ))}

                    {footer}
                </div>
            </div>
        </div>
    )
}

export default ReservationInvoice
