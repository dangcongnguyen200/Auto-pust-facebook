import { Module } from '@nestjs/common';
import { textKeywordsChecker } from './text-keywords.checker';
import { textLengthChecker } from './text-length.checker';
import { textLinksChecker } from './text-links.checker';
@Module({
  providers: [],
  exports: [],
})
export class CheckersModule {
  static getTextCheckers() {
    return [textKeywordsChecker, textLengthChecker, textLinksChecker];
  }
}
