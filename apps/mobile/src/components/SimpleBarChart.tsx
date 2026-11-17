import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../constants/theme';

export interface BarDatum {
  label: string;
  value: number;
}

interface Props {
  data: BarDatum[];
  maxValue?: number;
  height?: number;
  width?: number;
  showEveryNthLabel?: number;
  unit?: string;
}

function barColor(val: number): string {
  if (val < 30) return COLORS.low;
  if (val < 55) return COLORS.moderate;
  if (val < 78) return COLORS.heavy;
  return COLORS.severe;
}

export function SimpleBarChart({
  data,
  maxValue = 100,
  height = 140,
  width = 320,
  showEveryNthLabel = 1,
}: Props) {
  if (data.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No chart data available</Text>
      </View>
    );
  }

  const chartHeight = height - 26;
  const barSlot = width / data.length;
  const barWidth = Math.max(5, barSlot * 0.62);

  return (
    <View style={styles.wrapper}>
      <Svg width={width} height={height}>
        {data.map((item, idx) => {
          const ratio = Math.min(1, Math.max(0.03, item.value / maxValue));
          const barH = ratio * (chartHeight - 10);
          const x = idx * barSlot + (barSlot - barWidth) / 2;
          const y = chartHeight - barH;
          const showLabel = idx % showEveryNthLabel === 0;

          return (
            <React.Fragment key={`${item.label}-${idx}`}>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={barH}
                rx={3}
                fill={barColor(item.value)}
                opacity={0.92}
              />
              {showLabel && (
                <SvgText
                  x={x + barWidth / 2}
                  y={height - 6}
                  fontSize={9}
                  fill={COLORS.textSecondary}
                  textAnchor="middle"
                >
                  {item.label}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  empty: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
});
