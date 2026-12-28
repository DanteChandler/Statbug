// jsdom has no canvas drawing and logs an error whenever it is asked for one
if (typeof HTMLCanvasElement !== "undefined")
  HTMLCanvasElement.prototype.getContext = () => null
