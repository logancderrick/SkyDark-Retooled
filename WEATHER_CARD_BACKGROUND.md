# Customizing the Weather Card Background

You can upload a custom background image for the weather card directly from the SkyDark Settings tab. No source code editing required.

---

## How to Change the Weather Card Background

### Step 1: Open Settings
- Click the **Settings** icon in SkyDark
- Navigate to the **Display** tab

### Step 2: Upload Your Image
- Find the **Weather Card** section
- Click **Choose Image**
- Select a PNG or JPG file from your computer
- A preview appears immediately

### Step 3: Done!
- The image is saved automatically
- Your calendar page now shows your custom background
- Changes apply immediately (no page reload needed)

---

## Requirements

- **Format:** PNG or JPG
- **Size:** Images are compressed in the browser (downsized to a max dimension of 2048 px); the Home Assistant server caps the decoded image at 15 MB
- **Dimensions:** Recommended landscape (e.g., 1920x1080, 1280x720)
- **Best practices:**
  - High resolution (for crisp display on large screens)
  - Light text friendly (weather text is white with dark shadow)
  - Consider contrast with white text

---

## Recommended Image Sizes

| Display | Resolution | Aspect Ratio |
|---------|-----------|--------------|
| Mobile | 800x600 | 4:3 |
| Tablet | 1024x768 | 4:3 |
| Desktop | 1920x1080 | 16:9 |
| Ultra-wide | 3440x1440 | 21:9 |

For best results, use a **landscape-oriented image** (wider than tall).

---

## Tips for Good Results

### Background Style
- ✅ **Scenic images** — mountains, beaches, sky, nature
- ✅ **Subtle gradients** — blurred colors, soft transitions
- ✅ **Photography** — weather-related landscapes work great
- ❌ **Text overlays** — avoid (will be covered by weather info)
- ❌ **Overly bright** — hard to read white text

### Text Contrast
Weather text is white with a dark shadow. Make sure:
- Don't use pure white backgrounds
- Avoid very light pastels
- Dark to medium tones work best

### File Size
- Large files are compressed in the browser before upload
- Use JPG compression for photos (lossy, smaller files)
- Use PNG for graphics or when you need transparency

---

## Clearing the Custom Background

To go back to the default:
1. **Settings** → **Display** → **Weather Card**
2. Click the **Clear** button (if an image is uploaded)
3. Default background is restored immediately

---

## Storage & Persistence

- **Storage:** The image is stored in Home Assistant media under `Calendar Images`
- **Settings:** Only the media URL is saved in app settings (via the `skydark_calendar/save_weather_background` WebSocket command)
- **Persistence:** Survives app updates and page reloads; it is stored server-side, not in the browser

---

## Troubleshooting

### Image Not Showing
- Check file format (PNG or JPG)
- Try a different image file
- Refresh the page to force reload
- Check browser console (F12 → Console) for errors

### Image Is Blurry
- Try a higher resolution image
- Check that image dimensions match your display
- JPG compression may affect quality — try PNG

### Image Rejected or Too Large
- The Home Assistant server caps decoded images at 15 MB
- Reduce dimensions or compression
- Use JPG format (usually smaller than PNG)

### Image Changed Back to Default
- Confirm the image still exists in HA media (`Media → My Media → Calendar Images`)
- Re-upload the image if it was removed

---

## Technical Details

### Storage Location
- **Backend:** Image file saved in Home Assistant media (`Calendar Images`)
- **Settings:** Media URL saved in app settings via the `skydark_calendar/save_weather_background` WebSocket command (handled by `photo_media.py`)
- **Format:** The browser compresses the image before upload; the server stores the decoded file

### How It Works
1. User uploads an image via the file input
2. The browser compresses/resizes the image (max dimension 2048 px)
3. The panel sends a `skydark_calendar/save_weather_background` WebSocket command with the image data
4. `photo_media.py` writes the image to HA media (`Calendar Images`) and returns its URL
5. The URL is saved in app settings; `ImprovedWeatherCard` uses it if available
6. Falls back to the default if not set

### Performance
- **Lazy loaded:** Only downloaded when needed
- **Cached:** Browser caches the image
- **Responsive:** Scales appropriately for mobile/tablet/desktop
- **Optional:** Zero impact if not using a custom image

---

## Questions?

See the [README](README.md) for general info, or check the Settings tab for in-app help.
