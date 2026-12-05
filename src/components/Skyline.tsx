import { useEffect, useRef } from "react"
import { mount, stillPicture } from "../lib/skyline"

/** The living pixel-art night skyline behind the home intro (see src/lib/skyline.ts). */
export default function Skyline() {
    const host = useRef<HTMLDivElement>(null)
    useEffect(() => mount(host.current!), [])
    return (
        <div ref={host} className="hero-sky" aria-hidden="true">
            <img src={stillPicture()} alt="" decoding="sync" />
        </div>
    )
}
