import { handle } from './handler.ts'

Deno.serve((request: Request) => handle(request, (name) => Deno.env.get(name)))
