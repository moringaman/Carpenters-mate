import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { CutPart } from '../types';
import {
  calculateTimberRequirements,
  calculateCostEstimate,
  formatDimension,
  formatArea,
  formatPrice,
  mapWoodSpeciesToTimberCategory,
  CostEstimate,
} from '../utils/timberCalculator';
import { timberApi, TimberProduct } from '../services/TimberApiService';
import { colors, shadows } from '../theme';

interface TimberPriceCardProps {
  cutList: CutPart[];
  woodSpecies: string;
}

export default function TimberPriceCard({ cutList, woodSpecies }: TimberPriceCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>(mapWoodSpeciesToTimberCategory(woodSpecies));
  const [loading, setLoading] = useState(false);
  const [costEstimate, setCostEstimate] = useState<CostEstimate | null>(null);
  const [sheetProducts, setSheetProducts] = useState<TimberProduct[]>([]);
  const [solidProducts, setSolidProducts] = useState<TimberProduct[]>([]);

  const categories = [
    { id: 'mdf', label: 'MDF' },
    { id: 'plywood', label: 'Plywood' },
    { id: 'redwood', label: 'Redwood' },
    { id: 'whitewood', label: 'Whitewood' },
  ];

  useEffect(() => {
    loadPrices();
  }, [selectedCategory]);

  useEffect(() => {
    calculateCost();
  }, [cutList, sheetProducts, solidProducts]);

  const loadPrices = async () => {
    setLoading(true);
    try {
      const sheetCats = ['mdf', 'plywood'];
      const solidCats = ['redwood', 'whitewood'];
      
      const sheetProds: TimberProduct[] = [];
      const solidProds: TimberProduct[] = [];
      
      for (const cat of sheetCats) {
        const prods = await timberApi.getTimberByCategory(cat);
        console.log(`API fetch ${cat}:`, prods.length, 'items, first 3:', prods.slice(0,3).map(p => ({size: p.size, price: p.price})));
        sheetProds.push(...prods);
      }
      for (const cat of solidCats) {
        const prods = await timberApi.getTimberByCategory(cat);
        solidProds.push(...prods);
      }
      
      console.log('TOTAL sheetProds:', sheetProds.length, 'prices > 0:', sheetProds.filter(p => p.price > 0).length);
      setSheetProducts(sheetProds);
      setSolidProducts(solidProds);
    } catch (error) {
      console.log('API Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateCost = () => {
    console.log('calculateCost called, sheetProducts:', sheetProducts.length, 'solidProducts:', solidProducts.length);
    if (sheetProducts.length === 0) {
      console.log('NO PRODUCTS - skipping cost calc');
      return;
    }
    const estimate = calculateCostEstimate(cutList, sheetProducts, solidProducts);
    console.log('Cost estimate:', JSON.stringify(estimate, (key, val) => key === 'parts' ? '<parts>' : val, 2));
    setCostEstimate(estimate);
  };

  const totalArea = cutList
    .filter(p => p.category === 'sheet')
    .reduce((sum, p) => sum + (p.length * p.width * p.qty), 0);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Timber Cost Estimate</Text>
      
      <View style={styles.categorySelector}>
        {categories.map(cat => (
          <TouchableOpacity
            key={cat.id}
            style={[
              styles.categoryButton,
              selectedCategory === cat.id && styles.categoryButtonActive,
            ]}
            onPress={() => setSelectedCategory(cat.id)}
          >
            <Text
              style={[
                styles.categoryText,
                selectedCategory === cat.id && styles.categoryTextActive,
              ]}
            >
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Area Needed</Text>
          <Text style={styles.summaryValue}>{formatArea(totalArea)}</Text>
        </View>
        
        {costEstimate && costEstimate.totalPrice > 0 && (
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Estimated Cost</Text>
            <Text style={styles.priceValue}>
              {formatPrice(costEstimate.totalPrice)}
            </Text>
          </View>
        )}
        
        {costEstimate?.priceSource === 'manual' && (
          <Text style={styles.note}>
            Using estimated prices - API unavailable
          </Text>
        )}
      </View>

      <View style={styles.requirementsList}>
        <Text style={styles.sectionTitle}>SHEET MATERIALS</Text>
        
        {costEstimate?.sheetBreakdown.map((bd) => {
          return (
            <View key={`sheet-${bd.thickness}`} style={styles.requirementItem}>
              <View style={styles.reqHeader}>
                <Text style={styles.thickness}>{bd.thickness}mm Sheet</Text>
                <View style={styles.reqHeaderRight}>
                  <Text style={styles.reqPrice}>{formatPrice(bd.totalPrice)}</Text>
                </View>
              </View>
              
              <View style={styles.partsList}>
                {bd.parts.map((part) => (
                  <View key={`part-${part.name}-${part.areaM2}`} style={styles.partRow}>
                    <Text style={styles.partItem}>
                      {part.qty}x {part.name}
                    </Text>
                    <Text style={styles.partCost}>{formatPrice(part.cost)}</Text>
                  </View>
                ))}
              </View>

              {bd.sheetsNeeded > 0 && (
                <View style={styles.sheetsInfo}>
                  <Text style={styles.sheetsText}>
                    {bd.sheetsNeeded} sheet(s) @ {formatPrice(bd.pricePerSheet)}/sheet
                  </Text>
                </View>
              )}
            </View>
          );
        })}

        {costEstimate?.solidBreakdown && costEstimate.solidBreakdown.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 16 }]}>SOLID TIMBER</Text>
            {costEstimate.solidBreakdown.map((bd) => (
              <View key={`solid-${bd.thickness}-${bd.widthMm}`} style={styles.requirementItem}>
                <View style={styles.reqHeader}>
                  <Text style={styles.thickness}>{bd.widthMm}mm x {bd.thickness}mm</Text>
                  <View style={styles.reqHeaderRight}>
                    <Text style={styles.reqPrice}>{formatPrice(bd.totalPrice)}</Text>
                  </View>
                </View>
                
                <View style={styles.partsList}>
                  {bd.parts.map((part) => (
                    <View key={`solid-part-${part.name}`} style={styles.partRow}>
                      <Text style={styles.partItem}>
                        {part.qty}x {part.name}
                      </Text>
                      <Text style={styles.partCost}>{formatPrice(part.cost)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </View>

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 16,
  },
  categorySelector: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  categoryButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: colors.background,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  categoryTextActive: {
    color: colors.text,
  },
  summaryBox: {
    backgroundColor: colors.backgroundWarm,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  priceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  priceValue: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.accent,
  },
  note: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 8,
    fontStyle: 'italic',
  },
  requirementsList: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textLight,
    letterSpacing: 1,
    marginBottom: 12,
  },
  requirementItem: {
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  thickness: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  reqArea: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  reqHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reqPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accent,
  },
  partsList: {
    marginBottom: 8,
  },
  partRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  partItem: {
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
  },
  partCost: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
  sheetsInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 4,
  },
  sheetsText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  moreParts: {
    fontSize: 12,
    color: colors.primary,
    marginTop: 4,
    fontWeight: '600',
  },
  matchedProduct: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 4,
  },
  matchedLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    flex: 1,
  },
  matchedPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accent,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
