import Plotly from 'plotly.js-dist-min';
import createPlotlyComponent from 'react-plotly.js/factory';

const Plot = createPlotlyComponent(Plotly);

/**
 * Reusable responsive Plotly wrapper backed by plotly.js-dist-min for Vite compatibility.
 */
export default function PlotlyChart({ data, layout = {}, config = {}, className = 'w-full' }) {
  const mergedLayout = {
    autosize: true,
    font: {
      family: 'Inter, system-ui, -apple-system, sans-serif',
      color: '#475569',
      size: 11,
    },
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    ...layout,
  };

  const mergedConfig = {
    responsive: true,
    displayModeBar: false,
    ...config,
  };

  return (
    <div className={`min-w-0 ${className}`}>
      <Plot
        data={data}
        layout={mergedLayout}
        config={mergedConfig}
        useResizeHandler
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
}
