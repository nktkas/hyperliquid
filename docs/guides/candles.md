# Combine a candle snapshot with live updates

An hourly candle can arrive many times before the next hour starts. Use its opening time `t` as the key and replace the
current candle with each update. The volume `v` is already cumulative.

This example subscribes before requesting history. It buffers updates while HTTP is in flight and keeps the event with
the higher trade count `n` when both sources include the same candle. It uses public market data and requires no wallet.

In a new, empty directory outside the checkout, use Node.js 22.12+ to install the SDK and a browser chart.

```sh
npm init -y
npm install vite@6 @nktkas/hyperliquid@0.33 https://github.com/OpenByteInc/dinger-charts/releases/download/v0.1.0/dinger-charts-0.1.0.tgz
```

Save this as `index.html`. Run `npx vite` and open the local URL in a WebGL 2 browser.

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ETH hourly candles</title>
  <button id="stop" disabled>Stop stream</button>
  <span id="status" role="status">Loading ETH candles…</span>
  <div id="chart" style="height: 65vh; min-height: 340px"></div>
  <script type="module">
  import { HttpTransport, InfoClient, SubscriptionClient, WebSocketTransport } from "@nktkas/hyperliquid";
  import { createDingerChart } from "dinger-charts";
  import "dinger-charts/style.css";

  const chart = createDingerChart(document.querySelector("#chart"), {
    view: "cells",
    timeZone: "UTC",
    volumeUnit: "ETH",
    observations: false,
  });
  const info = new InfoClient({ transport: new HttpTransport() });
  const socket = new WebSocketTransport();
  const stream = new SubscriptionClient({ transport: socket });
  const market = { coin: "ETH", interval: "1h" };
  const stop = document.querySelector("#stop");
  const status = document.querySelector("#status");

  function toBar({ t, o, h, l, c, v }) {
    return { timestamp: t, open: +o, high: +h, low: +l, close: +c, volume: +v };
  }

  let pending = new Map();
  let latest;
  function receive(event) {
    if (pending) {
      const old = pending.get(event.t);
      if (!old || event.n >= old.n) pending.set(event.t, event);
      return;
    }
    if (latest && (event.t < latest.t || (event.t === latest.t && event.n < latest.n))) return;
    latest = event;
    chart.update(toBar(event));
  }

  try {
    const subscription = await stream.candle(market, receive);
    const startTime = Date.now() - 48 * 3600000;
    const history = await info.candleSnapshot({ ...market, startTime });
    history.forEach(receive);
    const rows = [...pending.values()].sort((a, b) => a.t - b.t);
    latest = rows.at(-1);
    pending = null;
    chart.setData(rows.map(toBar)).fitContent();
    status.textContent = "Receiving ETH hourly updates";
    stop.disabled = false;
    stop.onclick = async () => {
      stop.disabled = true;
      try {
        await subscription.unsubscribe();
      } finally {
        socket.close();
        status.textContent = "Stopped";
      }
    };
  } catch (error) {
    socket.close();
    status.textContent = error.message;
  }
  </script>
</html>
```

Use **Stop stream** to disconnect and keep the last chart visible. In a component, also call `chart.destroy()` when
removing its container. For longer sessions, limit retained history and request a new snapshot after a disconnect to
recover missed intervals.

Dinger Charts estimates volume by price within the candle range. Use the trades stream when you need the individual
execution prices.
