import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { PointerEvent, Ref } from 'react'

export type SignaturePadHandle = {
    clear: () => void
    isEmpty: () => boolean
    toDataURL: () => string | null
}

type SignaturePadProps = {
    ref?: Ref<SignaturePadHandle>
    onChange?: (empty: boolean) => void
    /** Placeholder shown while the canvas is blank; views pass a translated string. */
    hint?: string
}

type Point = { x: number; y: number }

/**
 * Minimal dependency-free signature canvas. Pointer events cover mouse,
 * stylus and touch; the bitmap is exported as a transparent PNG data URL and
 * then printed on the invoice like a scanned signature.
 */
const SignaturePad = ({ ref, onChange, hint = 'Signez ici' }: SignaturePadProps) => {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const drawingRef = useRef(false)
    const lastPointRef = useRef<Point | null>(null)
    const [empty, setEmpty] = useState(true)

    const setEmptyState = (next: boolean) => {
        setEmpty(next)
        onChange?.(next)
    }

    const prepareContext = () => {
        const canvas = canvasRef.current
        if (!canvas) {
            return null
        }

        const context = canvas.getContext('2d')
        if (!context) {
            return null
        }

        context.lineWidth = 2.2
        context.lineCap = 'round'
        context.lineJoin = 'round'
        context.strokeStyle = '#111827'
        context.fillStyle = '#111827'

        return context
    }

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) {
            return
        }

        const resize = () => {
            const ratio = window.devicePixelRatio || 1
            const rect = canvas.getBoundingClientRect()
            const width = Math.max(1, Math.floor(rect.width * ratio))
            const height = Math.max(1, Math.floor(rect.height * ratio))

            if (canvas.width === width && canvas.height === height) {
                return
            }

            canvas.width = width
            canvas.height = height

            const context = canvas.getContext('2d')
            if (context) {
                context.setTransform(ratio, 0, 0, ratio, 0, 0)
            }

            drawingRef.current = false
            lastPointRef.current = null
            setEmptyState(true)
        }

        resize()

        const observer = new ResizeObserver(resize)
        observer.observe(canvas)

        return () => observer.disconnect()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const pointFrom = (event: PointerEvent<HTMLCanvasElement>): Point => {
        const rect = event.currentTarget.getBoundingClientRect()

        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
        }
    }

    const startStroke = (event: PointerEvent<HTMLCanvasElement>) => {
        const context = prepareContext()
        if (!context) {
            return
        }

        event.currentTarget.setPointerCapture(event.pointerId)
        drawingRef.current = true

        const point = pointFrom(event)
        lastPointRef.current = point

        context.beginPath()
        context.arc(point.x, point.y, 1.1, 0, Math.PI * 2)
        context.fill()

        setEmptyState(false)
    }

    const continueStroke = (event: PointerEvent<HTMLCanvasElement>) => {
        if (!drawingRef.current) {
            return
        }

        const context = prepareContext()
        const last = lastPointRef.current
        if (!context || !last) {
            return
        }

        const point = pointFrom(event)
        context.beginPath()
        context.moveTo(last.x, last.y)
        context.lineTo(point.x, point.y)
        context.stroke()

        lastPointRef.current = point
    }

    const endStroke = (event: PointerEvent<HTMLCanvasElement>) => {
        drawingRef.current = false
        lastPointRef.current = null

        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
        }
    }

    const clear = () => {
        const canvas = canvasRef.current
        const context = canvas?.getContext('2d')

        if (!canvas || !context) {
            return
        }

        context.save()
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.clearRect(0, 0, canvas.width, canvas.height)
        context.restore()

        drawingRef.current = false
        lastPointRef.current = null
        setEmptyState(true)
    }

    useImperativeHandle(ref, () => ({
        clear,
        isEmpty: () => empty,
        toDataURL: () => (empty ? null : (canvasRef.current?.toDataURL('image/png') ?? null)),
    }))

    return (
        <div className="relative">
            <canvas
                ref={canvasRef}
                className="h-48 w-full touch-none rounded-lg border border-dashed border-gray-300 bg-white"
                onPointerDown={startStroke}
                onPointerMove={continueStroke}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
                onPointerLeave={endStroke}
            />
            {empty ? (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-gray-400">
                    {hint}
                </span>
            ) : null}
        </div>
    )
}

export default SignaturePad
