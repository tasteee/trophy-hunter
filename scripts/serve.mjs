import { createServer } from 'vite'

const server = await createServer({
  server: {
    hmr: false,
  },
})

await server.listen()
server.printUrls()
server.bindCLIShortcuts({ print: true })
