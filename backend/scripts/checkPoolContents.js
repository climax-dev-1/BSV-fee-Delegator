#!/usr/bin/env node

/**
 * Check UTXO Pool contents
 */

require('dotenv').config();
const { utils: redisUtils } = require('../src/config/redis');

async function checkPool() {
  try {
    console.log('Checking UTXO Pool contents...\n');

    // Get pool stats
    const stats = await redisUtils.hgetall('utxo:pool:stats');
    console.log('Pool Stats:', stats);
    console.log('');

    // Get all UTXO keys
    const utxoKeys = await redisUtils.hkeys('utxo:pool');
    console.log(`Found ${utxoKeys.length} UTXOs in pool\n`);

    // Get details of first few UTXOs
    if (utxoKeys.length > 0) {
      console.log('Sample UTXOs:');
      for (let i = 0; i < Math.min(5, utxoKeys.length); i++) {
        const utxoData = await redisUtils.hget('utxo:pool', utxoKeys[i]);
        if (utxoData) {
          const utxo = JSON.parse(utxoData);
          console.log(`\n${utxoKeys[i]}:`);
          console.log(`  Value: ${utxo.value} satoshis`);
          console.log(`  Status: ${utxo.status}`);
          console.log(`  Wallet: ${utxo.walletId}`);
          console.log(`  Address: ${utxo.address}`);
        }
      }
    }

    // Calculate actual total
    let actualTotal = 0;
    let availableCount = 0;
    let reservedCount = 0;

    for (const key of utxoKeys) {
      const utxoData = await redisUtils.hget('utxo:pool', key);
      if (utxoData) {
        const utxo = JSON.parse(utxoData);
        actualTotal += utxo.value || 0;
        if (utxo.status === 'available') availableCount++;
        if (utxo.status === 'reserved') reservedCount++;
      }
    }

    console.log('\n\nActual Totals:');
    console.log(`  Total UTXOs: ${utxoKeys.length}`);
    console.log(`  Total Value: ${actualTotal} satoshis (${(actualTotal / 100000000).toFixed(8)} BSV)`);
    console.log(`  Available: ${availableCount}`);
    console.log(`  Reserved: ${reservedCount}`);

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await redisUtils.quit();
  }
}

// Run check
checkPool();
