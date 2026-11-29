# Free cloud providers

MCP Hub offers five cloud models. Each appears once and may have multiple provider routes. Refreshing checks eligibility for those routes. The chat picker enables a model when at least one route is available for the configured account.

| Model | Eligible providers | Use |
| --- | --- | --- |
| DeepSeek V4.1 Flash | ModelScope | Coding, tool calls, and image inputs |
| Qwen 3.8 27B | ModelScope | General chat, coding, and image inputs |
| Nemotron 3 Ultra | Kilo, NVIDIA Build, OpenRouter | Planning and text-based tool calls |
| Nemotron 3.5 Super VL | NVIDIA Build, OpenRouter | Image inputs and tool calls |
| Reflection Beam | Kilo | Keyless coding and text-based tool calls |

The anonymous Kilo routes passed live coding, streaming, reasoning, and a tool round trip on November 29, 2026. Authenticated routes use the recorded verification results below. Add your own free-tier key in Settings and run **Test connection** before relying on a provider for long coding sessions.

| Provider | Access and eligibility |
| --- | --- |
| [Kilo Gateway](https://kilo.ai/docs/gateway/models-and-providers) | Anonymous requests use explicit catalog IDs that advertise free access and zero cost. Some models retain prompts for training, which the picker displays. |
| [OpenRouter](https://openrouter.ai/docs/guides/routing/model-variants/free) | Add a free-account key. An explicit `:free` ID must report zero input, output, and other inference charges. Requests enforce a zero maximum price at the router. The gateway's automatic model routers are excluded. |
| [NVIDIA Build](https://build.nvidia.com/models) | Add an NVIDIA Build developer API key. Candidates come from documented free hosted endpoints on `integrate.api.nvidia.com`. Partner and self-hosted endpoints are excluded. Eligible routes share the picker entry with their equivalent Kilo or OpenRouter routes. |
| [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) | Settings and catalog transport support an account ID and scoped token. Workers Paid can charge after the daily allowance. Account and model-specific free eligibility require verifiable billing status before inference can be enabled. Cloudflare also restricts some Kimi and GLM models to paid access. |
| [Gemini](https://ai.google.dev/gemini-api/docs/pricing) and [Groq](https://groq.com/pricing) | The existing credentials, catalog clients, and inference adapters are retained. They remain ineligible for cloud routing until the app can verify that the supplied credential cannot incur charges. |
| [OpenCode](https://opencode.ai/docs/console/api/inference/) | The public inference API rejects free-tier chat requests from third-party clients. |
| [Nous Portal](https://portal.nousresearch.com/) | Its free portal models do not establish free API access. API keys draw on pay-as-you-go credits. |
| [SambaNova](https://cloud.sambanova.ai/plans) | The current free plan requires adding a payment method and purchasing credits before inference. |

## Requested GLM, Kimi, MiniMax, and DeepSeek models

| Provider | Candidates and state |
| --- | --- |
| [ModelScope API Inference](https://modelscope.ai/docs/model-service/API-Inference/intro) | The international free API catalog lists `zai-org/GLM-4.7-Flash`, `zai-org/GLM-5.2`, `moonshotai/Kimi-K3.1-Pro`, `MiniMax/MiniMax-M3`, and `deepseek-ai/DeepSeek-V4.1-Flash-1017`. The app uses the first-party endpoint and excludes external or priced rows. After Alibaba Cloud account linking and ModelScope email verification, GLM 4.7 Flash, GLM 5.2, and DeepSeek V4.1 Flash passed live streaming, coding, reasoning, and tool tests. DeepSeek also passed image input. All three streamed through the MCP Hub web relay, which rejected the unverified MiniMax M3 route. ModelScope reported no serving provider for Kimi K3.1 Pro or MiniMax M3 despite their catalog listings, so those two ModelScope routes stay disabled. |
| [AMD Radeon Cloud](https://developer.amd.com.cn/radeon/tokenfactory) | Token Factory advertises an allowance for `GLM-5.3-Flash` and DeepSeek. AMD's exact GLM and DeepSeek detail records returned `free: false` and nonzero prices despite the public Free badge. The app blocks inference unless both the authorized catalog and AMD's price record confirm zero cost. |
| [NVIDIA Build](https://build.nvidia.com/models) | `moonshotai/kimi-k3.1-pro` passed streaming, TypeScript, reasoning, a tool round trip, and image input. `minimaxai/minimax-m3.1-flash` passed the same suite after selecting the documented thinking effort and retrying transient rate limits. |
| [FreeInference](https://freeinference.org/terms) | The research service may publish de-identified prompts, replies and tool results. Its terms prohibit confidential input. It is unsuitable for ordinary MCP Hub chats with private workspace context. |

For ModelScope testing, add `MODELSCOPE_API_TOKEN` as an environment secret and use the [international access-token page](https://modelscope.ai/my/myaccesstoken). Link the ModelScope profile to an Alibaba Cloud account, verify the email on the ModelScope profile, and use its own free inference access. Model quotas and availability vary.


## Availability and limits

A catalog refresh keeps an unchanged account's still-current routes during a temporary provider failure. A successful refresh removes withdrawn or priced routes. Saved selections outside the shortlist use **Automatic free model**. Settings supports adding a local model if you have a local server.

- Kilo publishes a shared limit of 200 free requests per hour per IP. Workspace deployments using the web relay can share the relay's IP. [Kilo usage and billing](https://kilo.ai/docs/gateway/usage-and-billing)
- OpenRouter allows 20 requests per minute and 50 requests per day on its no-purchase free tier. Failed requests count toward the daily quota. Its two shortlist models share that allowance. [OpenRouter free models](https://openrouter.ai/collections/free-models/)
- ModelScope documents a shared account quota and lower dynamic limits per model. Check the account's **Usage & Quota** panel. [ModelScope usage limits](https://modelscope.ai/docs/model-service/API-Inference/limits)
- Groq's free table lists 8,000 tokens per minute for GPT-OSS 120B and Qwen 3.8 27B. Gemini quotas depend on the project and model. These advertised quotas alone cannot establish that the key in MCP Hub is free-only. [Groq limits](https://console.groq.com/docs/rate-limits) · [Gemini limits](https://aistudio.google.com/docs/rate-limits)
- Cloudflare Workers AI Free includes 10,000 neurons per day. Some models require paid access and a paid account can incur overages. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

A single coding prompt can use multiple provider requests for planning, each tool round trip, implementation, and repair. Rate limits and output token caps apply to those requests.

Qwen 3.8 27B and Qwen 3.5 35B-A3B passed live ModelScope streaming, coding, reasoning, tool calls, and image input. The older Qwen 3.7 Plus ModelScope candidate returned HTTP 403. The GPT-OSS 120B and 20B and Llama 3.1 8B NVIDIA free endpoints are deprecated.

## Recorded live verification

| Route | Live result |
| --- | --- |
| Kilo `reflection/beam-free` | Passed anonymous streaming, TypeScript, reasoning, and a tool call with a follow-up result. |
| Kilo `nvidia/nemotron-3-ultra-550b-a55b:free` | Passed anonymous streaming, TypeScript, reasoning, and a tool call with a follow-up result. |
| Kilo `recursive/flint-v1.0:free` and `particle-ai/particle-1:free` | Streamed TypeScript, then failed the reasoning check. They remain disabled. |
| NVIDIA `nvidia/nemotron-3-ultra-550b-a55b` and `nvidia/nemotron-3.5-super-vl-120b-a12b` | Passed live streaming, TypeScript, reasoning, and a tool round trip. Super VL also passed the image check. |
| NVIDIA `z-ai/glm-5.3-flash`, `z-ai/glm-5.3`, and `nvidia/nemotron-3.5-lightning-30b-a3b` | Flash timed out with NVIDIA’s documented low reasoning budget. Short direct requests timed out in both streaming and non-streaming modes. The full GLM was absent from the account catalog, and the NVIDIA Lightning route did not pass its coding and streaming check. |
| OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | Passed authenticated zero-price streaming, TypeScript, reasoning, and a tool round trip in the initial run. The retry confirmed free-tier account status and passed live fallback from Kilo under a simulated HTTP 429. Its repeated coding exercise did not pass. It shares the Nemotron 3 Ultra selector entry with Kilo. |
| OpenRouter `nvidia/nemotron-3.5-lightning:free` and `nvidia/nemotron-3.5-super-vl:free` | Passed free-tier account verification, streaming, TypeScript, reasoning, and a tool round trip. Super VL also passed the image check. |
| OpenRouter `google/gemma-4-26b-a4b-it:free`, `google/gemma-4-31b-it:free`, and `particle-ai/particle-1:free` | Retry encountered HTTP 429. The routes remain disabled. |
| OpenRouter `recursive/flint-v1.0:free` | Tool calling returned HTTP 404. The route remains disabled. |

Place test credentials in your secure environment as `NVIDIA_API_KEY` and `OPENROUTER_API_KEY`. Store app credentials in Settings or Expo's encrypted device vault. Use an NVIDIA Build developer key and an OpenRouter account with no paid balance for live verification.

```sh
npm run verify:free-route -- kilo reflection/beam-free
npm run verify:free-route -- nvidia z-ai/glm-5.3-flash
npm run verify:free-route -- openrouter vendor/model:free
```

For GLM 5.3 Flash, the Direct and Web Relay clients send NVIDIA’s documented reasoning settings. Standard effort uses a low budget, and high effort requests a high budget. The route stays disabled until live verification passes. [NVIDIA model card](https://build.nvidia.com/z-ai/glm-5-3-flash/modelcard)

The command checks the live catalog before posting a request. For OpenRouter it also checks that the test credential reports free-tier access. It reports the phase and pass status without printing credentials, prompts, or provider errors. It checks incremental output, a small TypeScript exercise, a reasoning task, and advertised tool and image support. Record results and confirm the canonical model identity in `src/config/freeRouteEvidence.ts` before adding a route to the shortlist.

To verify cross-provider fallback, use a canonical model with at least two verified routes. The script simulates a rate limit on the initial route and requires a live stream from a different provider. This passed from Kilo to both OpenRouter and NVIDIA Build for Nemotron 3 Ultra.

```sh
node --import tsx scripts/verify-free-failover.ts nvidia/nemotron-3-ultra-550b-a55b
```

## Routing and Coding mode

Pick a particular model to restrict fallback to routes serving that canonical model. Automatic mode can try another verified model when a route fails before delivering answer text or a complete tool call. Once either has appeared, an interruption preserves the partial result. Web and Android Code mode use the same planning and build engine. The app presents the plan for approval when auto-run is off. Route choice accounts for required tools, image input, observed latency, rate limits, and remaining quota when providers publish it. MCP tool execution still uses the existing permission checks. The model picker and Settings show currently eligible routes and disclosed training terms.
