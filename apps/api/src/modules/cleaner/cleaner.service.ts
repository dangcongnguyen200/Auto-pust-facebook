import { Injectable } from '@nestjs/common';
import { CreateCheckDto, ApproveDto, RejectDto } from './cleaner.dto';
@Injectable()
export class CleanerService {
  async findAll() {
    return [];
  }
  async findOne(id: string) {
    return { id };
  }
  async create(dto: CreateCheckDto) {
    return { id: 'mock-id', ...dto };
  }
  async approve(id: string, _dto: ApproveDto) {
    return { id, status: 'APPROVED' };
  }
  async reject(id: string, _dto: RejectDto) {
    return { id, status: 'REJECTED' };
  }
  async remove(id: string) {
    return { success: true, id };
  }
}
