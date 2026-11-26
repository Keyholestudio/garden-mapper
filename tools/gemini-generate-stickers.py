# Gemini Sticker Generation via browser-use
# Generates 6 stickers, saves each to Downloads, then processes via pipeline.

import asyncio, os, sys
from pathlib import Path
from dotenv import load_dotenv
from browser_use import Agent, Browser, ChatAnthropic

load_dotenv(Path(r"C:\Users\RG\.openclaw\workspace\projects\parabolic-stocks\observer\.env"))

PROMPTS = [
    {
        "name": "schizophragma",
        "filename": "vine-climbing_schizophragma_XL_CA-US-FR-GB-AU",
        "prompt": """Aerial side view. Art style: moderately detailed watercolor painting — tasteful simplified representation of this plant with crisp edges, focusing on a primary characteristics of the plant, bold flat icon. Dark outline 2-3px max. No shadows. The plant must be Centered — occupying only 75% of the canvas width and height, leaving a wide empty background area around all sides. Vibrant and iconic.

Subject: Schizophragma hydrangeoides, climbing hydrangea vine. Dense bush foliage behind the lacecap flower heads.
Canvas: 512px square.
Suggested Colours: pure white sterile sepals #F8F8F0, pale cream #F5F0E8, bright green rounded leaves #5AB83A, mid-green #3A7A2A, dark outline #0A1A0A, flat solid magenta background (#FF00FF)
Shape: Correct proportions. No roots. Viewed from a 3/4 overhead angle, slight perspective depth."""
    },
    {
        "name": "schisandra",
        "filename": "vine-climbing_schisandra_L_CA-US-FR-GB-AU",
        "prompt": """Aerial side view. Art style: moderately detailed watercolor painting — tasteful simplified representation of this plant with crisp edges, focusing on a primary characteristics of the plant, bold flat icon. Dark outline 2-3px max. No shadows. The plant must be Centered — occupying only 75% of the canvas width and height, leaving a wide empty background area around all sides. Vibrant and iconic.

Subject: Schisandra chinensis, five-flavour berry vine. Dense foliage, trim around the plant 1-2px.
Canvas: 384px square.
Suggested Colours: vivid pink flowers #E87890, pale blush #F5A8C8, bright red berries #C84A2A, bright green #5AB83A, dark outline #0A1A0A, flat solid magenta background (#FF00FF)
Shape: Twining climber with pale pink flowers and vivid red berries in drooping clusters. Correct proportions. No roots. Viewed from a 3/4 overhead angle, slight perspective depth."""
    },
    {
        "name": "tomato",
        "filename": "vegetable-tall_tomato_M_CA-US-FR-GB-AU",
        "prompt": """Aerial side view. Art style: moderately detailed watercolor painting — tasteful simplified representation of this plant with crisp edges, focusing on a primary characteristics of the plant, bold flat icon. Dark outline 2-3px max. No shadows. The plant must be Centered — occupying only 75% of the canvas width and height, leaving a wide empty background area around all sides. Vibrant and iconic.

Subject: Tomato plant, tall fruiting vegetable.
Canvas: 256px square.
Suggested Colours: vivid red tomatoes #D42B1A, mid-green leaves #4A8A3A, bright green #5AB83A, yellow flowers #FFD700, brown stem #7A5C3A, dark outline #0A1A0A, flat solid magenta background (#FF00FF)
Shape: Tall upright tomato plant with clusters of ripe red tomatoes, yellow flowers, and lush green foliage. Stem at bottom, fruit and florals visible. Correct proportions. No roots. Viewed from a 3/4 overhead angle, slight perspective depth."""
    },
    {
        "name": "sweet-pepper",
        "filename": "vegetable-tall_sweet-pepper_M_CA-US-FR-GB-AU",
        "prompt": """Aerial side view. Art style: moderately detailed watercolor painting — tasteful simplified representation of this plant with crisp edges, focusing on a primary characteristics of the plant, bold flat icon. Dark outline 2-3px max. No shadows. The plant must be Centered — occupying only 75% of the canvas width and height, leaving a wide empty background area around all sides. Vibrant and iconic.

Subject: Sweet pepper plant, tall fruiting vegetable.
Canvas: 256px square.
Suggested Colours: vivid red pepper #D42B1A, golden yellow pepper #FFD700, bright green pepper #5AB83A, mid-green leaves #4A8A3A, white flowers #F8F8F0, dark outline #0A1A0A, flat solid magenta background (#FF00FF)
Shape: Bushy upright sweet pepper plant with glossy red, yellow and green bell peppers hanging from healthy green branches, clean healthy leaves with no spots or blemishes. Correct proportions. No roots. Viewed from a 3/4 overhead angle, slight perspective depth."""
    },
    {
        "name": "corn",
        "filename": "vegetable-tall_corn_XL_CA-US-FR-GB-AU",
        "prompt": """Aerial side view. Art style: moderately detailed watercolor painting — tasteful simplified representation of this plant with crisp edges, focusing on a primary characteristics of the plant, bold flat icon. Dark outline 2-3px max. No shadows. The plant must be Centered — occupying only 75% of the canvas width and height, leaving a wide empty background area around all sides. Vibrant and iconic.

Subject: Corn / Maize plant, tall vegetable.
Canvas: 512px square.
Suggested Colours: golden yellow corn #FFD700, pale yellow silk #F5E870, mid-green leaves #4A8A3A, bright green #5AB83A, brown tassel #8A5A2A, dark outline #0A1A0A, flat solid magenta background (#FF00FF)
Shape: Tall corn stalk with 2 full ears of corn with golden kernels and silk visible, broad arching leaves spreading wide to fill the frame, tassel at the top. Wide, lush composition filling 75% of canvas. Correct proportions. No roots. Viewed from a 3/4 overhead angle, slight perspective depth."""
    },
    {
        "name": "cherry-tomato",
        "filename": "vegetable-tall_cherry-tomato_M_CA-US-FR-GB-AU",
        "prompt": """Aerial side view. Art style: moderately detailed watercolor painting — tasteful simplified representation of this plant with crisp edges, focusing on a primary characteristics of the plant, bold flat icon. Dark outline 2-3px max. No shadows. The plant must be Centered — occupying only 75% of the canvas width and height, leaving a wide empty background area around all sides. Vibrant and iconic.

Subject: Cherry tomato plant, tall fruiting vegetable.
Canvas: 256px square.
Suggested Colours: vivid red cherry tomatoes #D42B1A, orange cherry tomatoes #E87820, mid-green leaves #4A8A3A, bright green #5AB83A, yellow flowers #FFD700, dark outline #0A1A0A, flat solid magenta background (#FF00FF)
Shape: Bushy cherry tomato plant loaded with clusters of small round red and orange cherry tomatoes, abundant lush foliage, yellow flowers. Compact bush shape filling the frame. Correct proportions. No roots. Viewed from a 3/4 overhead angle, slight perspective depth."""
    },
]

async def main():
    browser = Browser(cdp_url="http://127.0.0.1:9222")
    llm = ChatAnthropic(
        model="claude-sonnet-4-6",
        temperature=0.0,
        api_key=os.environ["ANTHROPIC_API_KEY"]
    )

    for i, sticker in enumerate(PROMPTS):
        print(f"\n{'='*60}")
        print(f"[{i+1}/{len(PROMPTS)}] Generating: {sticker['name']}")
        print(f"{'='*60}")

        task = f"""
You are on the Google Gemini page at https://gemini.google.com/u/2/app.

Your task: Generate ONE image using this exact prompt, then download it.

PROMPT TO SEND:
---
{sticker['prompt']}
---

Steps:
1. Click the text input box on the Gemini page
2. Type or paste the prompt above exactly as written
3. Submit it (press Enter or click the send button)
4. Wait up to 30 seconds for the image to be generated
5. When the image appears, right-click on it and save it to Downloads as: {sticker['filename']}.png
   - If right-click save doesn't work, click the download button on the image
6. Confirm the file has been saved and report success

Do NOT start a new chat. Use the current conversation. After saving, report "DONE: {sticker['filename']}.png saved to Downloads"
"""

        agent = Agent(task=task, llm=llm, browser=browser)
        result = await agent.run(max_steps=25)
        print(f"Result: {result}")

        # Brief pause between generations
        await asyncio.sleep(3)

    print("\n\nAll stickers generated! Check C:/Users/RG/Downloads/ for the files.")
    await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
