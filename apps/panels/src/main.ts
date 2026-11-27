import { mount } from 'svelte'
import App from './App.svelte'
import { type PanelSocket, WallConnection, bridgeSocketUrl } from './lib/wall-connection.svelte.ts'
import './styles.css'

// The browser's WebSocket carries every member PanelSocket names; its handlers take richer events.
const openSocket = (url: string) => new WebSocket(url) as unknown as PanelSocket
const connection = new WallConnection(bridgeSocketUrl(window.location), openSocket)
connection.start()

mount(App, { target: document.getElementById('app') as HTMLElement, props: { connection } })
