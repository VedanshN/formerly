import { useState, useEffect } from 'react'
import './App.css'
import Navbar from './components/Navbar'
import Hero from './components/Hero'
import FormGenerator from './components/FormGenerator'
import HowItWorks from './components/HowItWorks'
import Features from './components/Features'
import UseCases from './components/UseCases'
import Footer from './components/Footer'

function App() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <div className={`app ${mounted ? 'app--mounted' : ''}`}>
      <Navbar />
      <Hero />
      <FormGenerator />
      <HowItWorks />
      <Features />
      <UseCases />
      <Footer />
    </div>
  )
}

export default App
