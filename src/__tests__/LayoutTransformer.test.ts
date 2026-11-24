import { LayoutTransformer } from '../adapters/plotly/LayoutTransformer';

describe('LayoutTransformer', () => {
    const transformer = new LayoutTransformer();

    it('maps showLegend true to showlegend true', () => {
        const layout = transformer.transform({
            width: 400,
            height: 300,
            style: {
                showLegend: true
            }
        }, [], [], [], [], {});

        expect(layout.showlegend).toBe(true);
    });

    it('maps showLegend false to showlegend false', () => {
        const layout = transformer.transform({
            width: 400,
            height: 300,
            style: {
                showLegend: false
            }
        }, [], [], [], [], {});

        expect(layout.showlegend).toBe(false);
    });

    it('keeps forceLegend forcing the legend visible', () => {
        const layout = transformer.transform({
            width: 400,
            height: 300,
            style: {
                showLegend: false,
                forceLegend: true
            }
        }, [], [], [], [], {});

        expect(layout.showlegend).toBe(true);
    });

    it('preserves legend position mapping', () => {
        const layout = transformer.transform({
            width: 400,
            height: 300,
            style: {
                legendPosition: {
                    x: 0.25,
                    y: 0.75,
                    xAlign: 'right',
                    yAlign: 'top',
                    orientation: 'horizontal'
                }
            }
        }, [], [], [], [], {});

        expect(layout.legend).toEqual({
            x: 0.25,
            y: 0.75,
            xanchor: 'right',
            yanchor: 'top',
            orientation: 'h'
        });
    });

    describe('interaction mode none', () => {
        it('fixes the range of every cartesian axis without mutating the input layout', () => {
            const yaxis2 = { side: 'right' };
            const input: any = { width: 400, height: 300, interactionMode: 'none', yaxis2 };

            const layout = transformer.transform(input, [], [], [], [], {});

            expect(layout.dragmode).toBe(false);
            expect(layout.xaxis.fixedrange).toBe(true);
            expect(layout.yaxis.fixedrange).toBe(true);
            expect(layout.yaxis2).toEqual({ side: 'right', fixedrange: true });
            expect(yaxis2).toEqual({ side: 'right' });
        });

        it('locks axes by default because none is the default interaction mode', () => {
            const layout = transformer.transform({ width: 400, height: 300 }, [], [], [], [], {});

            expect(layout.xaxis.fixedrange).toBe(true);
            expect(layout.yaxis.fixedrange).toBe(true);
        });

        it('does not lock axes in zoom mode', () => {
            const layout = transformer.transform({ width: 400, height: 300, interactionMode: 'zoom', yaxis2: {} } as any, [], [], [], [{ id: 'y', position: 'left' } as any], {});

            expect(layout.xaxis?.fixedrange).toBeUndefined();
            expect(layout.yaxis?.fixedrange).toBeUndefined();
            expect(layout.yaxis2.fixedrange).toBeUndefined();
        });
    });
});
