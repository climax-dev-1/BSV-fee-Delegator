#!/usr/bin/env node

/**
 * Force add UTXOs to pool from cached data
 */

require('dotenv').config();
const { utils: redisUtils } = require('../src/config/redis');
const utxoPoolService = require('../src/services/utxoPoolService');

async function forceAddUTXOs() {
  try {
    console.log('Force adding UTXOs to pool from cache...\n');

    // Get all UTXO keys from cache
    const utxoKeys = await redisUtils.keys('wallet:*:utxos');
    console.log(`Found ${utxoKeys.length} wallet UTXO caches\n`);

    let totalAdded = 0;
    let totalAmount = 0;

    for (const key of utxoKeys) {
      // Extract wallet ID from key
      const parts = key.split(':');
      const walletId = parts[1];
      
      // Get cached UTXOs
      const cachedData = await redisUtils.get(key);
      if (!cachedData || !cachedData.utxos) continue;
      
      const utxos = cachedData.utxos;
      console.log(`\nWallet ${walletId}: ${utxos.length} UTXOs`);
      
      // Get wallet info
      const wallet = await redisUtils.get(`wallet:${walletId}`);
      if (!wallet) {
        console.log('  Wallet not found, skipping...');
        continue;
      }
      
      // Add each UTXO to pool
      for (const utxo of utxos) {
        if (utxo.value >= 546) { // Only add non-dust UTXOs
          try {
            await utxoPoolService.addUTXOToPool(utxo, walletId, wallet.userId);
            totalAdded++;
            totalAmount += utxo.value;
            console.log(`  Added: ${utxo.tx_hash}:${utxo.tx_pos} = ${utxo.value} sats`);
          } catch (error) {
            console.log(`  Error adding UTXO: ${error.message}`);
          }
        }
      }
    }

    // Recalculate stats
    console.log('\nRecalculating pool statistics...');
    const poolKey = 'utxo:pool';
    const statsKey = 'utxo:pool:stats';
    
    const poolUTXOKeys = await redisUtils.hkeys(poolKey);
    let recalcTotal = 0;
    let availableCount = 0;

    for (const key of poolUTXOKeys) {
      const utxoData = await redisUtils.hget(poolKey, key);
      if (utxoData) {
        const utxo = JSON.parse(utxoData);
        recalcTotal += utxo.value || 0;
        if (utxo.status === 'available') availableCount++;
      }
    }

    const stats = {
      totalAmount: recalcTotal.toString(),
      availableUTXOs: availableCount.toString(),
      reservedUTXOs: '0',
      lastUpdated: new Date().toISOString()
    };

    await redisUtils.hmset(statsKey, stats);

    console.log('\n\nSummary:');
    console.log(`  UTXOs added: ${totalAdded}`);
    console.log(`  Total amount: ${totalAmount} satoshis`);
    console.log(`  Pool total: ${recalcTotal} satoshis`);
    console.log(`  Available UTXOs: ${availableCount}`);

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await redisUtils.quit();
  }
}

// Run
forceAddUTXOs();
