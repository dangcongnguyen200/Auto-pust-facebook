import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ExternalWebsiteService } from '../external-website/external-website.service';

@Injectable()
export class BrowserAgentService {
  constructor(
    private prisma: PrismaService,
    private externalWebsiteService: ExternalWebsiteService,
  ) {}

  /**
   * Mở trang web và phân tích cấu trúc
   * @param url Đường dẫn website
   * @param userSession Phiên đăng nhập đã được cấp quyền (tùy chọn)
   * @returns Kết quả phân tích
   */
  async analyzeWebsite(url: string, userSession?: string): Promise<any> {
    // Validate URL
    let validatedUrl = url;
    if (!validatedUrl.startsWith('http://') && !validatedUrl.startsWith('https://')) {
      validatedUrl = `https://${url}`;
    }

    // Placeholder result - trong thực tế sẽ dùng puppeteer/playwright để scan trang
    return {
      url: validatedUrl,
      status: 'unknown',
      requiresLogin: false,
      formFields: [],
      extractedData: {
        title: null,
        description: null,
        price: null,
        address: null,
        phone: null,
        images: [],
      },
      needsLogin: false,
      loginInstructions: '',
    };
  }

  /**
   * Phân tích biểu mẫu trên trang web
   * @param url Đường dẫn website
   * @param userSession Phiên đăng nhập
   * @returns Thông tin biểu mẫu
   */
  async analyzeFormFields(url: string, userSession?: string): Promise<any> {
    // Placeholder - trong thực tế sẽ scan DOM và nhận diện các trường input
    return {
      url,
      fields: [
        // Placeholder fields
        {
          type: 'text',
          name: 'full_name',
          label: 'Họ và tên',
          required: false,
        },
        {
          type: 'text',
          name: 'email',
          label: 'Email',
          required: false,
        },
        {
          type: 'text',
          name: 'phone',
          label: 'Số điện thoại',
          required: false,
        },
      ],
      needsLogin: false,
      loginRequired: false,
    };
  }

  /**
   * Đọc dữ liệu từ biểu mẫu đã điền
   * @param url Đường dẫn website
   * @param userSession Phiên đăng nhập đã được cấp quyền
   * @returns Dữ liệu đã điền trong biểu mẫu
   */
  async readFilledForm(url: string, userSession?: string): Promise<any> {
    // Placeholder - trong thực tế sẽ scan DOM và lấy giá trị các trường đã điền
    return {
      url,
      filledFields: {},
      formTitle: null,
      formDescription: null,
      extractedData: {
        listingTitle: null,
        rentPrice: null,
        area: null,
        address: null,
        phone: null,
        images: [],
        amenities: [],
      },
      needsManualReview: true,
    };
  }

  /**
   * Phân tích dữ liệu bất động sản từ biểu mẫu
   * @param filledData Dữ liệu đã điền từ biểu mẫu
   * @returns Dữ liệu bất động sản đã cấu trúc
   */
  extractRentalListingData(filledData: any): any {
    return {
      listingType: 'rent',
      title: filledData.title || null,
      rentPrice: this.extractPrice(filledData.price),
      area: this.extractArea(filledData.area),
      address: filledData.address || null,
      province: filledData.province || null,
      district: filledData.district || null,
      ward: filledData.ward || null,
      street: filledData.street || null,
      bedrooms: this.extractBedrooms(filledData.bedrooms),
      bathrooms: this.extractBathrooms(filledData.bathrooms),
      furniture: filledData.furniture || null,
      utilities: filledData.utilities || null,
      phone: filledData.phone || null,
      images: filledData.images || [],
      description: filledData.description || null,
    };
  }

  private extractPrice(price: any): number | null {
    if (!price) return null;
    // Extract number from string like "5.000.000đ", "1.500 USD", etc.
    const numberStr = price.toString().replace(/[^0-9.-]/g, '');
    return numberStr ? parseFloat(numberStr) : null;
  }

  private extractArea(area: any): number | null {
    if (!area) return null;
    // Handle Vietnamese format with dots as thousand separators, commas as decimal
    const numberStr = area.toString().replace(/[^0-9.,]/g, '').replace(',', '.');
    return numberStr ? parseFloat(numberStr) : null;
  }

  private extractBedrooms(bedrooms: any): number | null {
    if (!bedrooms) return null;
    const numberStr = bedrooms.toString().replace(/[^0-9]/g, '');
    return numberStr ? parseInt(numberStr, 10) : null;
  }

  private extractBathrooms(bathrooms: any): number | null {
    if (!bathrooms) return null;
    const numberStr = bathrooms.toString().replace(/[^0-9.-]/g, '');
    return numberStr ? parseFloat(numberStr) : null;
  }
}