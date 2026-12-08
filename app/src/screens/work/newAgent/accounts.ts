// Which AI account a model runs on (`accountsModel.ts`, its data and rules), with each key naming its AI company as
// whoever shows Work does (`connection.mark`): the hosted app's "Claude key", the open app's "Anthropic key".
import { standing } from '@/slots';
import { CONNECTION_MARK } from '@/ui/slots';
import { nameCompaniesWith } from './accountsModel';

nameCompaniesWith((credentialType) => standing(CONNECTION_MARK).aiCompany(credentialType));

export * from './accountsModel';
