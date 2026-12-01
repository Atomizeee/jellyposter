# Changelog

## 1.0.2

### Fixed
- **Music artwork is no longer cropped.** Square (1:1) album covers now get a square frame in both the landscape and portrait layouts. Movie and show posters keep their 2:3 frame.

## 1.0.1

### Design
- **Landscape layout** for 16:9 and other wide displays: full-screen backdrop, poster on the left, and title, details, overview and progress bar on the right.
- **Portrait layout** for 9:16 and other tall displays: large poster with the details underneath.
- The layout switches automatically from the screen shape, so rotating a display or resizing the window just works. No settings needed.
- **Smoother transitions:** slow Ken Burns zoom on backdrops, a gentle zoom-in on new posters, and text that slides in line by line.
- Respects the system "reduce motion" setting.
- Backdrops are only downloaded when the landscape layout is in use.

## 1.0.0

- Initial release: now playing and recently added posters for Jellyfin.
