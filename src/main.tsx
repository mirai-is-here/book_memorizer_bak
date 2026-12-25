import { createRoot } from 'react-dom/client'

const root = document.getElementById('root')

if (!root) {
  throw new Error('Missing application root')
}

createRoot(root).render(
  <main>
    <h1>台本暗記アプリ</h1>
  </main>,
)
