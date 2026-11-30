// Copyright 2020-2025 SubQuery Pte Ltd authors & contributors
// SPDX-License-Identifier: GPL-3.0

import * as fs from 'fs';
import path from 'path';
import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { DbModule, CoreModule, MetaModule } from '@subql/node-core';
import { ConfigureModule } from './configure/configure.module';
import { FetchModule } from './indexer/fetch.module';

// The SDK `exports` map does not expose ./package.json, and the entry file depth differs between releases (lib/index.js vs lib/cjs/index.js),
// so walk up from the resolved entry to the package root.
function readStellarSdkVersion(): string {
  let dir = path.dirname(require.resolve('@stellar/stellar-sdk'));
  for (;;) {
    const packageJsonPath = path.join(dir, 'package.json');
    if (fs.existsSync(packageJsonPath)) {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      if (pkg.name === '@stellar/stellar-sdk') {
        return pkg.version;
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error('Unable to find the @stellar/stellar-sdk package.json');
    }
    dir = parent;
  }
}
const stellarSdkVersion = readStellarSdkVersion();
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { version: packageVersion } = require('../package.json');

@Module({
  imports: [
    DbModule.forRoot(),
    EventEmitterModule.forRoot(),
    ConfigureModule.register(),
    ScheduleModule.forRoot(),
    CoreModule,
    FetchModule,
    MetaModule.forRoot({
      version: packageVersion,
      sdkVersion: { name: '@stellar/stellar-sdk', version: stellarSdkVersion },
    }),
  ],
  controllers: [],
})
export class AppModule {}
