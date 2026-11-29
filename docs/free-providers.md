# Free cloud providers

MCP Hub uses Gemini as its primary provider and Kilo Gateway as its keyless backup. Each cloud model appears once. Catalog refresh checks availability for the shortlist.

| Model | Provider | Use |
| --- | --- | --- |
| Gemini 4 Hydrogen | Google Gemini | Daily chat, coding, screenshots, and tool calls |
| Nemotron 3 Ultra | Kilo Gateway | Keyless planning and coding backup |
| Reflection Beam | Kilo Gateway | Keyless fallback when the other Kilo model is unavailable |

## Set up Gemini

1. Open [AI Studio API keys](https://aistudio.google.com/apikey) and create a key on a project with billing disabled.
2. Save it in **Settings → Provider API keys** and confirm the project's billing status.
3. Select **Automatic free model** to prefer Gemini and switch to Kilo when a request can be retried on another model.

Google offers Hydrogen on the free tier and charges for it on paid projects. MCP Hub checks model availability, and the project billing confirmation comes from you. Disconnect this key before enabling billing. Gemini requests use standard GenerateContent and MCP function declarations. [Gemini 4 Hydrogen pricing](https://aistudio.google.com/docs/pricing#gemini-4-hydrogen) · [Gemini API setup](https://aistudio.google.com/docs/get-started)

Gemini limits vary by project and model. Kilo publishes 200 free requests per hour per IP, shared by its two models. A coding prompt can use multiple requests for planning, tool calls, building, and verification. [Gemini rate limits](https://aistudio.google.com/docs/rate-limits) · [Kilo usage and billing](https://kilo.ai/docs/gateway/usage-and-billing)

Reflection Beam and Nemotron 3 Ultra passed live anonymous tests on November 29, 2026. Gemini's app route has automated coverage, and account-specific live verification requires a Gemini free-project key.

## Check Kilo from a developer environment

```sh
npm run verify:free-route -- kilo reflection/beam-free
npm run verify:free-route -- kilo nvidia/nemotron-3-ultra-550b-a55b:free
```

The check exercises streamed code, reasoning, and a tool round trip. Provider route evidence lives in `src/config/freeRouteEvidence.ts`.

## Routing and Coding mode

Pick a particular model to restrict fallback to routes serving that canonical model. Automatic mode can try another verified model when a route fails before delivering answer text or a complete tool call. Once either has appeared, an interruption preserves the partial result. Web and Android Code mode use the same planning and build engine. The app presents the plan for approval when auto-run is off. Route choice accounts for required tools, image input, observed latency, rate limits, and remaining quota when providers publish it. MCP tool execution still uses the existing permission checks. The model picker and Settings show currently eligible routes and disclosed training terms.
