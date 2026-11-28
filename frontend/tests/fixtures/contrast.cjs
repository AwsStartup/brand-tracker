const getContrast = locator => locator.evaluate(element => {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const ancestors = [];
  for (let node = element; node; node = node.parentElement) ancestors.unshift(node);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 1, 1);
  for (const node of ancestors) {
    context.fillStyle = getComputedStyle(node).backgroundColor;
    context.fillRect(0, 0, 1, 1);
  }
  const background = context.getImageData(0, 0, 1, 1).data;
  context.fillStyle = getComputedStyle(element).color;
  context.fillRect(0, 0, 1, 1);
  const text = context.getImageData(0, 0, 1, 1).data;
  const luminance = ([r, g, b]) => [r, g, b]
    .map(value => value / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const [low, high] = [luminance(background), luminance(text)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
});

module.exports = getContrast;
