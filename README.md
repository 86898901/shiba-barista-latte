[![make.fun bounty](https://make.fun/badge/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f.svg)](https://make.fun/bounty/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f)
[![Rank](https://make.fun/badge/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f/86898901/shiba-barista-latte/rank.svg)](https://make.fun/bounty/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f)
[![Reward](https://make.fun/badge/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f/86898901/shiba-barista-latte/reward.svg)](https://make.fun/bounty/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f)

# Signed with a Paw

An original illustration for the make.fun **Shiba Barista Latte Art Sprint** bounty. A Shiba barista sticks out a tongue in concentration as the last pour lands beside a foam heart and a tiny paw-print signature.

## Render

Use Node.js 24. No packages, network access, or external assets are needed.

```sh
OUTPUT_DIR=./out node main.ts
```

The renderer writes `./out/entry.png`. Without `OUTPUT_DIR`, it writes `/output/entry.png`. It draws curves and gradients at triple resolution, downsamples to 1024 × 1024, and encodes the PNG with a custom chunk writer, CRC32, and Node's zlib.

## Test

```sh
node test.ts
```

The test renders into a temporary directory, verifies the PNG signature, dimensions, checksums, file size, and color variety, then removes the temporary files.
