jest.mock('../Plotly', () => ({
    __esModule: true,
    default: { newPlot: jest.fn(), relayout: jest.fn(), restyle: jest.fn(), purge: jest.fn() }
}));

import { ChartService } from '../ChartService';
import { ChartAdapter } from '../types/config';
import { AxisPosition, InteractionMode } from '../Constants';
import { PlotlyAdapter } from '../adapters/PlotlyAdapter';
import Plotly from '../Plotly';

describe('ChartService', () => {
    it('should delegate deselect to the adapter', () => {
        const adapter: ChartAdapter = {
            render: jest.fn(),
            destroy: jest.fn(),
            on: jest.fn(),
            off: jest.fn(),
            setInteractionMode: jest.fn(),
            setSelectMode: jest.fn(),
            deselect: jest.fn()
        };

        const service = new ChartService('chart-1', adapter);

        service.deselect();

        expect(adapter.deselect).toHaveBeenCalledTimes(1);
    });

    it('should render with margins updated for the configured axes', () => {
        const adapter: ChartAdapter = {
            render: jest.fn(),
            destroy: jest.fn(),
            on: jest.fn(),
            off: jest.fn(),
            setInteractionMode: jest.fn(),
            setSelectMode: jest.fn(),
            deselect: jest.fn()
        };
        const container = {} as HTMLElement;
        const service = new ChartService('chart-1', adapter);

        service.mount(container);
        service.setConfig({
            data: [],
            axes: [{ id: 'y1', position: AxisPosition.Left }],
            layout: { width: 500, height: 300 }
        });

        expect(adapter.render).toHaveBeenCalledWith(container, expect.objectContaining({
            layout: expect.objectContaining({
                margin: expect.objectContaining({ l: 60, r: 40 })
            })
        }));
    });

    describe('interaction mode none with the Plotly adapter', () => {
        const axes = [
            { id: 'left', position: AxisPosition.Left },
            { id: 'right', position: AxisPosition.Right },
            { id: 'bottom', position: AxisPosition.Bottom }
        ];
        const lastRenderedLayout = () => (Plotly as any).newPlot.mock.calls.at(-1)[2];

        beforeEach(() => jest.clearAllMocks());

        it('locks all axes on the initial render', () => {
            const service = new ChartService('chart-1', new PlotlyAdapter());
            service.mount({} as HTMLElement);
            service.setConfig({ data: [], axes, layout: { width: 500, height: 300, interactionMode: InteractionMode.None } });

            const layout = lastRenderedLayout();
            expect([layout.xaxis.fixedrange, layout.yaxis.fixedrange, layout.yaxis2.fixedrange]).toEqual([true, true, true]);
        });

        it('keeps all axes locked after switching to none, although setInteractionMode re-renders', () => {
            const service = new ChartService('chart-1', new PlotlyAdapter());
            service.mount({} as HTMLElement);
            service.setConfig({ data: [], axes, layout: { width: 500, height: 300, interactionMode: InteractionMode.Zoom } });
            expect(lastRenderedLayout().yaxis2.fixedrange).toBeUndefined();

            service.setInteractionMode(InteractionMode.None);

            const layout = lastRenderedLayout();
            expect(layout.dragmode).toBe(false);
            expect([layout.xaxis.fixedrange, layout.yaxis.fixedrange, layout.yaxis2.fixedrange]).toEqual([true, true, true]);
        });

        it('unlocks the axes again when switching from none to zoom', () => {
            const service = new ChartService('chart-1', new PlotlyAdapter());
            service.mount({} as HTMLElement);
            service.setConfig({ data: [], axes, layout: { width: 500, height: 300, interactionMode: InteractionMode.None } });

            service.setInteractionMode(InteractionMode.Zoom);

            const layout = lastRenderedLayout();
            expect(layout.dragmode).toBe('zoom');
            expect([layout.xaxis.fixedrange, layout.yaxis.fixedrange, layout.yaxis2.fixedrange]).toEqual([undefined, undefined, undefined]);
        });
    });
});
