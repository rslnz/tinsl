# tinsl

[Open tinsl Studio](https://rslnz.github.io/tinsl/studio/) to make animated overlays for OBS Studio in your browser. It's free and requires no account.

<a href="https://rslnz.github.io/tinsl/">
  <img src="public/preview.png" width="600" alt="tinsl logo under strings of glowing stars and falling confetti">
</a>

## What you can make

- **Webcam frames.** Trace the edge of your camera source with Christmas lights and tinsel. Change the bulb shapes, colors and blink pattern.
- **Winter scenes.** Put snow caps and icicles along the top of a frame. Add falling snow across the scene and adjust the wind.
- **Celebrations.** Mix confetti and sparkles for a birthday or New Year's stream.
- **Custom effects.** Start with rain or use your own images, GIFs and emojis as particles.

## Edit a scene live

1. In OBS Studio, open **Tools → WebSocket Server Settings**. Enable the server and open **Show Connect Info**.
2. In [tinsl Studio](https://rslnz.github.io/tinsl/studio/), select **Connect OBS**. Check the server address, enter the password and select **Connect**.
3. Choose a scene and a source, then add a decoration. To review your edits before they go live, turn off **Auto-apply changes** in **OBS settings** before editing. Select **Apply** when ready.

## Use an offline HTML overlay

1. Create a widget in tinsl and add your decorations. Select **Export HTML** and note the Browser Source size if shown.
2. Choose **Download HTML**. In OBS, add a **Browser** source, check **Local file** and select the downloaded file.
3. Set the source dimensions to match the export. Place the browser source above the video you want to decorate.

OBS can display the exported file with the editor closed. For an editable backup, select **Project → Download backup** to save a JSON file. Standalone widgets are stored locally in your browser.
