# Refresh the Mission Control walkthrough

The landing page plays an edited recording of the OMAR 0.4.2 checkout demo. The terminal shot revisits the author during the same run. The last shot shows the selection changing between two steps in the run trace. The language and workflow checks sections use a separate [ReviewFlow program](public/landing/review-flow.omar) and its [recorded Lean results](https://github.com/omar-os/omar/blob/65463561abffa4d24a06132e5d886646320f8e34/web/tests/fixtures/review-flow-properties.json).

## Capture a new run

Record a clean Mission Control window in a disposable session. Use the same run for the entire recording. Keep the browser chrome, unrelated workflows, local paths and credentials out of the frame. Record the OMAR version, program, run ID, checks and verdict with the private raw footage.

1. Ask “Build two coding agents to fix shipping at checkout. One writes the patch. One reviews it.”
2. Supply the example “A $52 cart with a $2.01 discount should pay $5 shipping. Free shipping starts at $50 after discounts.” The example Python function in `checkout.py` is below.
3. Configure two Codex roles. Have the author repair only this function. Run the six checkout checks on its candidate before handing it to the reviewer. Ask the reviewer to compare discounts of $2.01 and $2.00 on the same $52 cart.
4. Inspect the generated program and its diagram. Confirm the deployment in the recording session. Double-click the author while it is running. Return to the diagram and follow the handoff. In Traces, select the author and then the reviewer. Keep the steps, elapsed times, and inputs visible together.
5. Confirm that the run actually passed the six checks and the reviewer reported the two expected charges. Keep captions focused on what visitors can do in Mission Control. The checkout details belong in the recording only.

```python
def handle(cart):
    subtotal = cart["subtotal_cents"]
    discount = cart["discount_cents"]
    return {"shipping_cents": 0 if subtotal >= 5000 else 500}
```

| Subtotal in cents | Discount in cents | Expected shipping in cents |
| ---: | ---: | ---: |
| 4999 | 0 | 500 |
| 5000 | 0 | 0 |
| 5001 | 0 | 0 |
| 5200 | 201 | 500 |
| 5200 | 200 | 0 |
| 5205 | 200 | 0 |

## Assemble the clips

The script assembles a 21-second edit and exports it at 1.4× speed. The 15-second video keeps all 630 frames. The times below refer to the exported video. Use the original 1440 × 900 application recordings and the 964 × 410 terminal recording. The older launch master already contains camera movements. Using that as input would reintroduce the repeated zooms.

| Chapter | Start | Original clips in the checkout directory | Visible action |
| --- | ---: | --- | --- |
| Build | 0 s | `01-type-request.mp4`, `window/reply.mp4`, `window/proposal.mp4`, `06-team.mp4` | Type the prompt. Pair the sent request with OMAR’s actual proposal, omitting repository setup. Show the generated workflow. |
| Run | 5.36 s | `09-confirm.mp4`, `10-start.mp4`, `11-handoff.mp4`, `window/handoff.mp4` | Confirm the run. Hold the graph steady as the author and reviewer finish. |
| Inspect | 10 s | `17-author-session.mp4`, `window/inspect-step.mp4` | Open the author’s terminal, then show the run trace at 12 seconds. Switch from the author to the reviewer in the same view. |

Run the following command from the website root with Node and FFmpeg installed. Keep the raw captures outside `public`.

```sh
node scripts/prepare-walkthrough.mjs /path/to/footage/checkout
```

The script writes the MP4 and poster. For new recordings, adjust the source time ranges and fixed crops in [the editing script](scripts/prepare-walkthrough.mjs). Check that the graph nodes stay aligned and all controls and messages remain legible. Update the duration, captions, chapters and product version in [MissionControlDemo.astro](src/components/MissionControlDemo.astro). Verify both languages, manual chapter jumps, fullscreen captions, the transcript and reduced motion playback.
