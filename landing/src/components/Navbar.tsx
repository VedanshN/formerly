import { useState, useEffect } from 'react'
import './Navbar.css'

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav className={`navbar ${scrolled ? 'navbar--scrolled' : ''}`}>
      <div className="navbar__inner container">
        <div className="navbar__logo">
          <span className="navbar__logo-mark">F</span>
          <span className="navbar__logo-text">ormerly</span>
        </div>
        <a href="#app" className="navbar__cta">
          Open App
        </a>
      </div>
    </nav>
  )
}
