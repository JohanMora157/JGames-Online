import { Component, type ReactNode } from 'react'

export class GameBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }

  static getDerivedStateFromError() {
    return { error: true }
  }

  render() {
    if (!this.state.error) return this.props.children
    return <div role="alert"><p>No se pudo iniciar el juego.</p><button onClick={() => this.setState({ error: false })}>Reintentar</button></div>
  }
}
