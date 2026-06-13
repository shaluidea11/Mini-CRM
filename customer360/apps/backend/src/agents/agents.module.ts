import { Module } from '@nestjs/common';
import { CustomerIntelligenceService } from './customer-intelligence.service';
import { SegmentationAgentService } from './segmentation-agent.service';
import { CampaignAgentService } from './campaign-agent.service';

@Module({
  providers: [CustomerIntelligenceService, SegmentationAgentService, CampaignAgentService],
  exports: [CustomerIntelligenceService, SegmentationAgentService, CampaignAgentService],
})
export class AgentsModule {}
